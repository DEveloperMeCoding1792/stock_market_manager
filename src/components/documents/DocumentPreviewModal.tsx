import { Download, FileSpreadsheet } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatDateIST, formatFileSize } from '../../lib/formatters';
import {
  downloadPrivateDocumentBlob,
  getPrivateDocumentSignedUrl,
} from '../../services/documentsService';
import { triggerBlobDownload } from '../../services/reportExportService';
import { parseStatementFile } from '../../services/statementParserService';
import type { TradeDocument } from '../../types/domain';
import { Modal } from '../ui/Modal';

interface DocumentPreviewModalProps {
  document: TradeDocument | null;
  onClose: () => void;
  onOpenImport?: (doc: TradeDocument) => void;
}

export function DocumentPreviewModal({
  document: doc,
  onClose,
  onOpenImport,
}: DocumentPreviewModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [tableHeaders, setTableHeaders] = useState<string[]>([]);
  const [tableRows, setTableRows] = useState<Record<string, string>[]>([]);

  useEffect(() => {
    if (!doc) return;
    let active = true;
    setLoading(true);
    setError(null);
    setSignedUrl(null);
    setTableHeaders([]);
    setTableRows([]);

    const ext = doc.file_ext.toLowerCase();
    (async () => {
      try {
        if (ext === 'csv' || ext === 'xlsx') {
          const blob = await downloadPrivateDocumentBlob(doc.storage_path);
          const parsed = await parseStatementFile(blob, ext);
          if (!active) return;
          setTableHeaders(parsed.headers);
          setTableRows(parsed.rawRows.slice(0, 200));
        } else {
          const url = await getPrivateDocumentSignedUrl(doc.storage_path, 300);
          if (!active) return;
          setSignedUrl(url);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to preview document.');
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [doc]);

  const handleDownload = async () => {
    if (!doc) return;
    const blob = await downloadPrivateDocumentBlob(doc.storage_path);
    triggerBlobDownload(blob, doc.file_name);
  };

  if (!doc) return null;
  const ext = doc.file_ext.toLowerCase();

  return (
    <Modal
      open={Boolean(doc)}
      onClose={onClose}
      title={doc.title}
      size="xl"
      footer={
        <>
          {(ext === 'csv' || ext === 'xlsx') && onOpenImport && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                onClose();
                onOpenImport(doc);
              }}
            >
              <FileSpreadsheet size={15} /> Review & Import Executions
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={() => void handleDownload()}>
            <Download size={15} /> Download Original
          </button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Close
          </button>
        </>
      }
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 16,
          fontSize: '0.8rem',
          color: 'var(--text-muted)',
          marginBottom: 14,
        }}
      >
        <span>File: {doc.file_name}</span>
        <span>Size: {formatFileSize(doc.file_size_bytes)}</span>
        <span>Date: {formatDateIST(doc.statement_date)}</span>
        <span>Access: Private Signed URL (5m expiry)</span>
      </div>

      {loading && <div className="skeleton-line" style={{ height: 320 }} />}
      {error && <div className="alert alert-danger">{error}</div>}

      {!loading && !error && ext === 'pdf' && signedUrl && (
        <div>
          <div className="alert alert-info" style={{ marginBottom: 10 }}>
            PDF preview rendered via secure private signed URL. If your statement is scanned or
            unstructured, review the values below and record trades manually in Trading Journal.
          </div>
          <iframe
            src={signedUrl}
            title={doc.title}
            style={{
              width: '100%',
              height: '65vh',
              border: '1px solid var(--border-subtle)',
              borderRadius: 6,
              background: '#fff',
            }}
          />
        </div>
      )}

      {!loading && !error && (ext === 'jpg' || ext === 'jpeg' || ext === 'png') && signedUrl && (
        <div style={{ textAlign: 'center' }}>
          <img
            src={signedUrl}
            alt={doc.title}
            style={{
              maxWidth: '100%',
              maxHeight: '68vh',
              borderRadius: 8,
              border: '1px solid var(--border-subtle)',
            }}
          />
        </div>
      )}

      {!loading && !error && (ext === 'csv' || ext === 'xlsx') && tableHeaders.length > 0 && (
        <div className="table-wrap" style={{ maxHeight: '62vh', border: '1px solid var(--border-subtle)', borderRadius: 6 }}>
          <table className="data-table">
            <thead>
              <tr>
                {tableHeaders.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tableRows.map((row, idx) => (
                <tr key={idx}>
                  {tableHeaders.map((h) => (
                    <td key={h}>{row[h] ?? ''}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
