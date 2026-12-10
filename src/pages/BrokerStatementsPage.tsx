import { Download, Edit2, Eye, FileSpreadsheet, FileUp, Lock, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { DocumentPreviewModal } from '../components/documents/DocumentPreviewModal';
import { DocumentUploadModal } from '../components/documents/DocumentUploadModal';
import { StatementImportModal } from '../components/documents/StatementImportModal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { DOCUMENT_CATEGORIES } from '../constants/market';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useTradingData } from '../hooks/useTradingData';
import { formatDateIST, formatFileSize } from '../lib/formatters';
import {
  deletePrivateDocument,
  downloadPrivateDocumentBlob,
  updateDocumentMetadata,
} from '../services/documentsService';
import { triggerBlobDownload } from '../services/reportExportService';
import type { DocumentCategory, TradeDocument } from '../types/domain';

export function BrokerStatementsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { documents, documentMappings, brokers, refreshAll } = useTradingData();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [showUpload, setShowUpload] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<TradeDocument | null>(null);
  const [importDoc, setImportDoc] = useState<TradeDocument | null>(null);
  const [editingDoc, setEditingDoc] = useState<TradeDocument | null>(null);
  const [deletingDoc, setDeletingDoc] = useState<TradeDocument | null>(null);

  // Edit metadata form
  const [editTitle, setEditTitle] = useState('');
  const [editCat, setEditCat] = useState<DocumentCategory>('CONTRACT_NOTE');
  const [editDate, setEditDate] = useState('');
  const [editDesc, setEditDesc] = useState('');

  const brokerMap = useMemo(() => new Map(brokers.map((b) => [b.id, b.name])), [brokers]);
  const linkCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of documentMappings) {
      map.set(m.document_id, (map.get(m.document_id) ?? 0) + 1);
    }
    return map;
  }, [documentMappings]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((d) => {
      if (categoryFilter !== 'ALL' && d.category !== categoryFilter) return false;
      if (q) {
        const hay = `${d.title} ${d.file_name} ${d.description ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [documents, search, categoryFilter]);

  const openEditMeta = (doc: TradeDocument) => {
    setEditingDoc(doc);
    setEditTitle(doc.title);
    setEditCat(doc.category);
    setEditDate(doc.statement_date ?? '');
    setEditDesc(doc.description ?? '');
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id || !editingDoc) return;
    try {
      await updateDocumentMetadata(user.id, editingDoc.id, {
        title: editTitle.trim(),
        category: editCat,
        statement_date: editDate || null,
        description: editDesc.trim() || null,
      });
      setEditingDoc(null);
      showToast('Metadata updated', 'success');
      await refreshAll();
    } catch (err) {
      showToast('Update failed', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Broker Statements & Documents</h2>
          <p>
            Private encrypted document vault with in-app preview, trade linking, and review-based
            CSV/XLSX execution import.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setShowUpload(true)}>
          <FileUp size={16} /> Upload Document
        </button>
      </div>

      <div className="alert alert-info">
        <Lock size={16} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          All uploaded statements are stored in a private Supabase Storage bucket with owner-only
          RLS policies. Previews and downloads use temporary authenticated signed URLs — never
          public links.
        </div>
      </div>

      <div className="card">
        <div className="table-toolbar">
          <input
            type="text"
            className="input"
            style={{ maxWidth: 320 }}
            placeholder="Search document title, filename..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="select"
            style={{ width: 'auto' }}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="ALL">All Categories</option>
            {DOCUMENT_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<FileSpreadsheet size={22} />}
            title="No documents uploaded"
            description="Upload contract notes, daily tradebooks (CSV/XLSX), P&L statements, or trade screenshots."
            action={
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowUpload(true)}>
                <FileUp size={14} /> Upload First Document
              </button>
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Title & File</th>
                  <th>Category</th>
                  <th>Broker</th>
                  <th>Date</th>
                  <th>Size</th>
                  <th>Linked Trades</th>
                  <th>Import Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((doc) => {
                  const ext = doc.file_ext.toLowerCase();
                  const canImport = ext === 'csv' || ext === 'xlsx';
                  return (
                    <tr key={doc.id}>
                      <td>
                        <strong>{doc.title}</strong>
                        <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                          {doc.file_name} ({ext.toUpperCase()})
                        </div>
                      </td>
                      <td>{doc.category.replace('_', ' ')}</td>
                      <td>{doc.broker_id ? (brokerMap.get(doc.broker_id) ?? '—') : 'General'}</td>
                      <td>{formatDateIST(doc.statement_date)}</td>
                      <td className="mono">{formatFileSize(doc.file_size_bytes)}</td>
                      <td className="mono">{linkCountMap.get(doc.id) ?? 0}</td>
                      <td>
                        <span
                          className={`badge ${
                            doc.import_status === 'IMPORTED'
                              ? 'badge-profit'
                              : doc.import_status === 'PARTIAL'
                                ? 'badge-warning'
                                : 'badge-neutral'
                          }`}
                        >
                          {doc.import_status}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 5 }}>
                          <button
                            type="button"
                            className="btn-icon"
                            title="Preview"
                            onClick={() => setPreviewDoc(doc)}
                          >
                            <Eye size={14} />
                          </button>
                          {canImport && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => setImportDoc(doc)}
                            >
                              Import
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn-icon"
                            title="Download"
                            onClick={async () => {
                              const blob = await downloadPrivateDocumentBlob(doc.storage_path);
                              triggerBlobDownload(blob, doc.file_name);
                            }}
                          >
                            <Download size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn-icon"
                            title="Edit Metadata"
                            onClick={() => openEditMeta(doc)}
                          >
                            <Edit2 size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn-icon"
                            title="Delete"
                            onClick={() => setDeletingDoc(doc)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <DocumentUploadModal open={showUpload} onClose={() => setShowUpload(false)} />

      <DocumentPreviewModal
        document={previewDoc}
        onClose={() => setPreviewDoc(null)}
        onOpenImport={(doc) => setImportDoc(doc)}
      />

      <StatementImportModal document={importDoc} onClose={() => setImportDoc(null)} />

      <Modal
        open={Boolean(editingDoc)}
        onClose={() => setEditingDoc(null)}
        title="Edit Document Metadata"
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setEditingDoc(null)}>
              Cancel
            </button>
            <button type="submit" form="edit-doc-meta" className="btn btn-primary">
              Save
            </button>
          </>
        }
      >
        <form id="edit-doc-meta" onSubmit={(e) => void handleSaveMeta(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="field">
            <label>Title *</label>
            <input type="text" className="input" required value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
          </div>
          <div className="field">
            <label>Category</label>
            <select className="select" value={editCat} onChange={(e) => setEditCat(e.target.value as DocumentCategory)}>
              {DOCUMENT_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Statement Date</label>
            <input type="date" className="input" value={editDate} onChange={(e) => setEditDate(e.target.value)} />
          </div>
          <div className="field">
            <label>Description</label>
            <input type="text" className="input" value={editDesc} onChange={(e) => setEditDesc(e.target.value)} />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingDoc)}
        title="Delete Document"
        message={`Permanently delete "${deletingDoc?.title}" from private storage?`}
        confirmLabel="Delete"
        danger
        onConfirm={async () => {
          if (!user?.id || !deletingDoc) return;
          await deletePrivateDocument(user.id, deletingDoc);
          setDeletingDoc(null);
          showToast('Document deleted', 'success');
          await refreshAll();
        }}
        onCancel={() => setDeletingDoc(null)}
      />
    </div>
  );
}
