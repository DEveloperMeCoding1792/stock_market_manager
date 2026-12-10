import { FileUp, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DOCUMENT_CATEGORIES } from '../../constants/market';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { useTradingData } from '../../hooks/useTradingData';
import { formatFileSize, toISTDateKey } from '../../lib/formatters';
import { uploadPrivateDocument, validateDocumentFile } from '../../services/documentsService';
import type { DocumentCategory } from '../../types/domain';
import { Modal } from '../ui/Modal';

interface DocumentUploadModalProps {
  open: boolean;
  onClose: () => void;
  defaultTradeId?: string;
}

export function DocumentUploadModal({ open, onClose, defaultTradeId }: DocumentUploadModalProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { brokers, trades, documents, refreshAll } = useTradingData();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const [title, setTitle] = useState('');
  const [brokerId, setBrokerId] = useState('');
  const [category, setCategory] = useState<DocumentCategory>('CONTRACT_NOTE');
  const [statementDate, setStatementDate] = useState(toISTDateKey());
  const [description, setDescription] = useState('');
  const [selectedTradeIds, setSelectedTradeIds] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFiles([]);
    setTitle('');
    setBrokerId(brokers.find((b) => b.is_default)?.id ?? '');
    setCategory(defaultTradeId ? 'TRADE_SCREENSHOT' : 'CONTRACT_NOTE');
    setStatementDate(toISTDateKey());
    setDescription('');
    setSelectedTradeIds(defaultTradeId ? [defaultTradeId] : []);
    setErrorMsg(null);
  }, [open, defaultTradeId, brokers]);

  const handleAddFiles = (fileList: FileList | null) => {
    if (!fileList) return;
    const next: File[] = [];
    const errors: string[] = [];
    for (const file of Array.from(fileList)) {
      const check = validateDocumentFile(file);
      if (!check.valid) {
        errors.push(`${file.name}: ${check.error}`);
      } else {
        next.push(file);
      }
    }
    if (errors.length > 0) {
      setErrorMsg(errors.join(' '));
    } else {
      setErrorMsg(null);
    }
    if (next.length > 0) {
      setFiles((prev) => [...prev, ...next]);
      if (!title && next.length === 1) {
        setTitle(next[0].name.replace(/\.[^/.]+$/, ''));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    if (files.length === 0) {
      setErrorMsg('Please select at least one valid document to upload.');
      return;
    }

    setUploading(true);
    setErrorMsg(null);
    let uploadedCount = 0;

    try {
      for (const file of files) {
        const docTitle =
          files.length === 1 && title.trim()
            ? title.trim()
            : title.trim()
              ? `${title.trim()} — ${file.name}`
              : file.name.replace(/\.[^/.]+$/, '');

        await uploadPrivateDocument({
          userId: user.id,
          file,
          title: docTitle,
          brokerId: brokerId || null,
          category,
          statementDate: statementDate || null,
          description: description.trim() || null,
          tradeIds: selectedTradeIds,
          existingDocuments: documents,
        });
        uploadedCount += 1;
      }

      showToast(
        `Uploaded ${uploadedCount} document(s)`,
        'success',
        'Stored securely in private encrypted bucket.',
      );
      await refreshAll();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Document upload failed.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Upload Broker Statement / Document"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={uploading}>
            Cancel
          </button>
          <button type="submit" form="doc-upload-form" className="btn btn-primary" disabled={uploading}>
            {uploading ? 'Uploading...' : `Upload ${files.length > 0 ? `(${files.length})` : ''}`}
          </button>
        </>
      }
    >
      <form id="doc-upload-form" onSubmit={(e) => void handleSubmit(e)}>
        {errorMsg && <div className="alert alert-danger">{errorMsg}</div>}

        <div
          className={`dropzone ${dragging ? 'is-dragging' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            handleAddFiles(e.dataTransfer.files);
          }}
          onClick={() => fileInputRef.current?.click()}
          style={{ marginBottom: 14 }}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.csv,.xlsx,.jpg,.jpeg,.png"
            style={{ display: 'none' }}
            onChange={(e) => handleAddFiles(e.target.files)}
          />
          <FileUp size={26} style={{ color: 'var(--accent-primary)', marginBottom: 6 }} />
          <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>
            Drag & drop files here or click to browse
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 4 }}>
            Supported: PDF, CSV, XLSX, JPG, JPEG, PNG (Max 10 MB per file · Private storage)
          </div>
        </div>

        {files.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 14 }}>
            {files.map((f, idx) => (
              <div
                key={`${f.name}-${idx}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '6px 10px',
                  borderRadius: 6,
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: '0.8rem',
                }}
              >
                <span>
                  <strong>{f.name}</strong> ({formatFileSize(f.size)})
                </span>
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                >
                  <X size={13} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="form-grid" style={{ marginBottom: 12 }}>
          <div className="field">
            <label>Document Title *</label>
            <input
              type="text"
              className="input"
              required={files.length <= 1}
              placeholder="e.g. Zerodha Contract Note 10 Nov"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Category</label>
            <select
              className="select"
              value={category}
              onChange={(e) => setCategory(e.target.value as DocumentCategory)}
            >
              {DOCUMENT_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Broker</label>
            <select
              className="select"
              value={brokerId}
              onChange={(e) => setBrokerId(e.target.value)}
            >
              <option value="">None / General</option>
              {brokers.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Statement Date</label>
            <input
              type="date"
              className="input"
              value={statementDate}
              onChange={(e) => setStatementDate(e.target.value)}
            />
          </div>
          <div className="field full-span">
            <label>Description</label>
            <input
              type="text"
              className="input"
              placeholder="Optional notes about this statement"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="field full-span">
            <label>Link to Trades (Optional)</label>
            <select
              multiple
              className="select"
              style={{ minHeight: 90 }}
              value={selectedTradeIds}
              onChange={(e) =>
                setSelectedTradeIds(Array.from(e.target.selectedOptions).map((o) => o.value))
              }
            >
              {trades.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.trade_code} — {t.symbol} ({t.trade_date})
                </option>
              ))}
            </select>
            <span className="field-hint">Hold Ctrl/Cmd to select multiple trades.</span>
          </div>
        </div>
      </form>
    </Modal>
  );
}
