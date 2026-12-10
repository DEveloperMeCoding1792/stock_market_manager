import { ALLOWED_DOCUMENT_EXTENSIONS, MAX_DOCUMENT_SIZE_BYTES } from '../constants/market';
import { getSupabaseClient } from '../lib/supabase';
import type {
  DocumentCategory,
  DocumentTradeMapping,
  ImportStatus,
  TradeDocument,
} from '../types/domain';
import { logAuditEvent } from './auditService';

const BUCKET_NAME = 'broker-statements';

export async function fetchDocumentsAndMappings(userId: string): Promise<{
  documents: TradeDocument[];
  mappings: DocumentTradeMapping[];
}> {
  const supabase = getSupabaseClient();
  const [docsRes, mapRes] = await Promise.all([
    supabase
      .from('trade_documents')
      .select('*')
      .eq('user_id', userId)
      .order('statement_date', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false }),
    supabase.from('document_trade_mappings').select('*').eq('user_id', userId),
  ]);
  if (docsRes.error) throw new Error(docsRes.error.message);
  if (mapRes.error) throw new Error(mapRes.error.message);
  return {
    documents: (docsRes.data ?? []) as TradeDocument[],
    mappings: (mapRes.data ?? []) as DocumentTradeMapping[],
  };
}

export async function computeFileSha256(file: File): Promise<string | null> {
  try {
    if (!window.crypto?.subtle) return null;
    const buffer = await file.arrayBuffer();
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', buffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return null;
  }
}

export function validateDocumentFile(file: File): { valid: boolean; ext: string; error?: string } {
  const parts = file.name.split('.');
  const ext = parts.length > 1 ? parts[parts.length - 1].toLowerCase() : '';
  if (!ALLOWED_DOCUMENT_EXTENSIONS.includes(ext as (typeof ALLOWED_DOCUMENT_EXTENSIONS)[number])) {
    return {
      valid: false,
      ext,
      error: `Unsupported file format ".${ext}". Allowed: PDF, CSV, XLSX, JPG, JPEG, PNG.`,
    };
  }
  if (file.size <= 0) {
    return { valid: false, ext, error: 'File is empty (0 bytes).' };
  }
  if (file.size > MAX_DOCUMENT_SIZE_BYTES) {
    return {
      valid: false,
      ext,
      error: `File exceeds the 10 MB free-tier upload limit (${(file.size / (1024 * 1024)).toFixed(2)} MB).`,
    };
  }
  return { valid: true, ext };
}

export interface UploadDocumentParams {
  userId: string;
  file: File;
  title: string;
  brokerId: string | null;
  category: DocumentCategory;
  statementDate: string | null;
  description: string | null;
  tradeIds: string[];
  existingDocuments: TradeDocument[];
}

export async function uploadPrivateDocument(params: UploadDocumentParams): Promise<{
  document: TradeDocument;
  mappings: DocumentTradeMapping[];
}> {
  const { valid, ext, error: fileError } = validateDocumentFile(params.file);
  if (!valid) throw new Error(fileError);

  const sha256 = await computeFileSha256(params.file);
  if (sha256) {
    const duplicate = params.existingDocuments.find((d) => d.file_sha256 === sha256);
    if (duplicate) {
      throw new Error(
        `Duplicate file detected: "${duplicate.title}" (${duplicate.file_name}) has the exact same file content.`,
      );
    }
  }

  const supabase = getSupabaseClient();
  const year = (params.statementDate ?? new Date().toISOString().slice(0, 10)).slice(0, 4);
  const safeName = params.file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const uniqueId = crypto.randomUUID();
  const storagePath = `${params.userId}/${year}/${uniqueId}-${safeName}`;

  const mimeType =
    params.file.type ||
    (ext === 'csv'
      ? 'text/csv'
      : ext === 'xlsx'
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : ext === 'pdf'
          ? 'application/pdf'
          : 'application/octet-stream');

  const { error: uploadError } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(storagePath, params.file, {
      contentType: mimeType,
      upsert: false,
    });

  if (uploadError) throw new Error(`Storage upload failed: ${uploadError.message}`);

  const { data: docRow, error: dbError } = await supabase
    .from('trade_documents')
    .insert({
      user_id: params.userId,
      broker_id: params.brokerId || null,
      title: params.title.trim(),
      file_name: params.file.name,
      file_ext: ext,
      mime_type: mimeType,
      file_size_bytes: params.file.size,
      file_sha256: sha256,
      storage_bucket: BUCKET_NAME,
      storage_path: storagePath,
      category: params.category,
      statement_date: params.statementDate || null,
      description: params.description || null,
      import_status: 'NOT_IMPORTED',
    })
    .select()
    .single();

  if (dbError) {
    // Clean up orphaned file in private bucket
    await supabase.storage.from(BUCKET_NAME).remove([storagePath]);
    throw new Error(dbError.message);
  }

  const createdDoc = docRow as TradeDocument;
  let createdMappings: DocumentTradeMapping[] = [];

  if (params.tradeIds.length > 0) {
    const mapRows = params.tradeIds.map((tradeId) => ({
      user_id: params.userId,
      document_id: createdDoc.id,
      trade_id: tradeId,
    }));
    const { data: mData, error: mErr } = await supabase
      .from('document_trade_mappings')
      .insert(mapRows)
      .select();
    if (!mErr && mData) {
      createdMappings = mData as DocumentTradeMapping[];
    }
  }

  await logAuditEvent(params.userId, 'trade_document', createdDoc.id, 'UPLOAD', {
    file_name: createdDoc.file_name,
    category: createdDoc.category,
  });

  return { document: createdDoc, mappings: createdMappings };
}

/**
 * Generates a short-lived private signed URL (never public).
 */
export async function getPrivateDocumentSignedUrl(
  storagePath: string,
  expiresInSeconds = 300,
): Promise<string> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.storage
    .from(BUCKET_NAME)
    .createSignedUrl(storagePath, expiresInSeconds);
  if (error || !data?.signedUrl) {
    throw new Error(error?.message ?? 'Unable to generate secure signed URL.');
  }
  return data.signedUrl;
}

export async function downloadPrivateDocumentBlob(storagePath: string): Promise<Blob> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.storage.from(BUCKET_NAME).download(storagePath);
  if (error || !data) {
    throw new Error(error?.message ?? 'Unable to download document.');
  }
  return data;
}

export async function updateDocumentMetadata(
  userId: string,
  documentId: string,
  updates: Partial<
    Pick<
      TradeDocument,
      'title' | 'broker_id' | 'category' | 'statement_date' | 'description' | 'import_status'
    >
  >,
): Promise<TradeDocument> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('trade_documents')
    .update(updates)
    .eq('id', documentId)
    .eq('user_id', userId)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as TradeDocument;
}

export async function markDocumentImportStatus(
  userId: string,
  documentId: string,
  status: ImportStatus,
): Promise<TradeDocument> {
  return updateDocumentMetadata(userId, documentId, { import_status: status });
}

export async function deletePrivateDocument(
  userId: string,
  doc: TradeDocument,
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error: storageErr } = await supabase.storage
    .from(doc.storage_bucket || BUCKET_NAME)
    .remove([doc.storage_path]);
  if (storageErr) {
    throw new Error(`Storage deletion failed: ${storageErr.message}`);
  }
  const { error: dbErr } = await supabase
    .from('trade_documents')
    .delete()
    .eq('id', doc.id)
    .eq('user_id', userId);
  if (dbErr) throw new Error(dbErr.message);
  await logAuditEvent(userId, 'trade_document', doc.id, 'DELETE', { file_name: doc.file_name });
}

export async function linkDocumentToTrade(
  userId: string,
  documentId: string,
  tradeId: string,
): Promise<DocumentTradeMapping> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('document_trade_mappings')
    .insert({ user_id: userId, document_id: documentId, trade_id: tradeId })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as DocumentTradeMapping;
}

export async function unlinkDocumentFromTrade(
  userId: string,
  documentId: string,
  tradeId: string,
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('document_trade_mappings')
    .delete()
    .eq('user_id', userId)
    .eq('document_id', documentId)
    .eq('trade_id', tradeId);
  if (error) throw new Error(error.message);
}
