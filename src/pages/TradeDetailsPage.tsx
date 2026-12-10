import {
  AlertTriangle,
  ArrowLeft,
  Edit2,
  Eye,
  FileUp,
  Link2,
  Plus,
  Trash2,
  Unlink,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { DocumentPreviewModal } from '../components/documents/DocumentPreviewModal';
import { DocumentUploadModal } from '../components/documents/DocumentUploadModal';
import { ExecutionFormModal } from '../components/trades/ExecutionFormModal';
import { TradeFormModal } from '../components/trades/TradeFormModal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { StatCard } from '../components/ui/StatCard';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useTradingData } from '../hooks/useTradingData';
import { formatDateIST, formatDateTimeIST, formatINR } from '../lib/formatters';
import { linkDocumentToTrade, unlinkDocumentFromTrade } from '../services/documentsService';
import { deleteExecution, deleteTrade } from '../services/tradesService';
import type { TradeDocument, TradeTransaction } from '../types/domain';

export function TradeDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();
  const {
    computedTrades,
    brokers,
    strategies,
    documents,
    documentMappings,
    journalEntries,
    refreshAll,
  } = useTradingData();

  const computed = useMemo(
    () => computedTrades.find((t) => t.trade.id === id) ?? null,
    [computedTrades, id],
  );

  const [showEditTrade, setShowEditTrade] = useState(false);
  const [showExecModal, setShowExecModal] = useState(false);
  const [editingExec, setEditingExec] = useState<TradeTransaction | null>(null);
  const [deletingExec, setDeletingExec] = useState<TradeTransaction | null>(null);
  const [confirmDeleteTrade, setConfirmDeleteTrade] = useState(false);

  const [showUploadDoc, setShowUploadDoc] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<TradeDocument | null>(null);
  const [linkDocId, setLinkDocId] = useState('');

  if (!computed) {
    return (
      <div className="card">
        <div className="card-body">
          <EmptyState
            icon={<AlertTriangle size={22} />}
            title="Trade not found"
            description="This trade record does not exist or may have been deleted."
            action={
              <Link to="/journal" className="btn btn-primary btn-sm">
                Back to Trading Journal
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  const { trade, transactions } = computed;
  const brokerName = brokers.find((b) => b.id === trade.broker_id)?.name ?? 'Default';
  const strategyName = strategies.find((s) => s.id === trade.strategy_id)?.name ?? 'Unassigned';

  const linkedDocIds = new Set(
    documentMappings.filter((m) => m.trade_id === trade.id).map((m) => m.document_id),
  );
  const linkedDocuments = documents.filter((d) => linkedDocIds.has(d.id));
  const unlinkedDocuments = documents.filter((d) => !linkedDocIds.has(d.id));
  const tradeJournalNotes = journalEntries.filter((j) => j.trade_id === trade.id);

  const handleLinkExisting = async () => {
    if (!user?.id || !linkDocId) return;
    try {
      await linkDocumentToTrade(user.id, linkDocId, trade.id);
      setLinkDocId('');
      showToast('Document linked to trade', 'success');
      await refreshAll();
    } catch (err) {
      showToast('Link failed', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const handleUnlinkDoc = async (docId: string) => {
    if (!user?.id) return;
    try {
      await unlinkDocumentFromTrade(user.id, docId, trade.id);
      showToast('Document unlinked', 'info', 'Original file remains preserved in Broker Statements.');
      await refreshAll();
    } catch (err) {
      showToast('Unlink failed', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Link to="/journal" className="btn-icon" aria-label="Back to journal">
            <ArrowLeft size={16} />
          </Link>
          <div>
            <h2>
              {trade.trade_code} · {trade.symbol} ({trade.exchange})
            </h2>
            <p>
              {trade.stock_name} · {trade.trading_style} · {trade.direction} · Broker: {brokerName} ·
              Strategy: {strategyName}
            </p>
          </div>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowEditTrade(true)}>
            <Edit2 size={14} /> Edit Trade
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              setEditingExec(null);
              setShowExecModal(true);
            }}
          >
            <Plus size={14} /> Add Execution
          </button>
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => setConfirmDeleteTrade(true)}
          >
            <Trash2 size={14} /> Delete
          </button>
        </div>
      </div>

      {computed.sequenceWarnings.map((warn, i) => (
        <div key={i} className="alert alert-warning">
          <AlertTriangle size={16} /> <span>{warn}</span>
        </div>
      ))}

      {/* Core Trade Summary KPIs */}
      <div className="kpi-grid-dense">
        <StatCard
          label="Status"
          value={computed.derivedStatus}
          subtext={`Entry: ${computed.totalEntryQty} · Exit: ${computed.totalExitQty} · Open: ${computed.openQty}`}
        />
        <StatCard
          label="Avg Entry / Exit"
          value={formatINR(computed.avgEntryPrice)}
          subtext={`Exit: ${formatINR(computed.avgExitPrice)}`}
        />
        <StatCard
          label="Gross Realized P&L"
          value={formatINR(computed.grossRealizedPnl, true)}
          tone={computed.grossRealizedPnl >= 0 ? 'profit' : 'loss'}
        />
        <StatCard
          label="Total Charges"
          value={formatINR(computed.totalCharges)}
          subtext={`Closed Alloc: ${formatINR(computed.allocatedClosedCharges)}`}
        />
        <StatCard
          label="Net Realized P&L"
          value={formatINR(computed.netRealizedPnl, true)}
          tone={computed.netRealizedPnl >= 0 ? 'profit' : 'loss'}
        />
        <StatCard
          label="Unrealized P&L"
          value={
            computed.openQty > 0
              ? computed.grossUnrealizedPnl !== null
                ? formatINR(computed.grossUnrealizedPnl, true)
                : 'Price Not Set'
              : '₹0.00'
          }
          subtext={
            computed.openQty > 0
              ? `Remaining Cost: ${formatINR(computed.remainingCostBasis)}`
              : 'Position fully closed'
          }
        />
        <StatCard
          label="Planned R:R"
          value={computed.plannedRiskReward ? `1 : ${computed.plannedRiskReward}` : '—'}
          subtext={`SL: ${formatINR(trade.stop_loss)} · Target: ${formatINR(trade.target_price)}`}
        />
        <StatCard
          label="Trade Duration"
          value={
            computed.holdingDurationHours !== null ? `${computed.holdingDurationHours} hrs` : 'Open'
          }
          subtext={`Trade Date: ${formatDateIST(trade.trade_date)}`}
        />
      </div>

      {/* Execution Ledger */}
      <div className="card" style={{ marginBottom: 18 }}>
        <div className="card-header">
          <div>
            <h3>Execution Ledger ({transactions.length})</h3>
            <div className="card-subtitle">Chronological buy and sell transactions for this trade</div>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              setEditingExec(null);
              setShowExecModal(true);
            }}
          >
            <Plus size={14} /> Add Execution
          </button>
        </div>
        <div className="table-wrap">
          {transactions.length === 0 ? (
            <EmptyState
              icon={<Plus size={20} />}
              title="No executions logged"
              description="Add your buy or sell executions to calculate entry cost, partial exits, and P&L."
            />
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Time (IST)</th>
                  <th>Side</th>
                  <th className="num">Qty</th>
                  <th className="num">Price (₹)</th>
                  <th className="num">Turnover</th>
                  <th className="num">Charges</th>
                  <th>Ref</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td>{formatDateTimeIST(tx.transaction_time)}</td>
                    <td>
                      <span className={`badge ${tx.transaction_type === 'BUY' ? 'badge-profit' : 'badge-loss'}`}>
                        {tx.transaction_type}
                      </span>
                    </td>
                    <td className="num">{tx.quantity}</td>
                    <td className="num">{formatINR(tx.execution_price)}</td>
                    <td className="num">{formatINR(tx.quantity * tx.execution_price)}</td>
                    <td className="num">{formatINR(tx.total_charges)}</td>
                    <td className="mono">{tx.transaction_ref || '—'}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 5 }}>
                        <button
                          type="button"
                          className="btn-icon"
                          onClick={() => {
                            setEditingExec(tx);
                            setShowExecModal(true);
                          }}
                        >
                          <Edit2 size={13} />
                        </button>
                        <button
                          type="button"
                          className="btn-icon"
                          onClick={() => setDeletingExec(tx)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Partial Exit Breakdown */}
      {computed.partialExits.length > 0 && (
        <div className="card" style={{ marginBottom: 18 }}>
          <div className="card-header">
            <div>
              <h3>Partial & Full Exit Cost-Basis Allocation</h3>
              <div className="card-subtitle">Exact weighted-average cost allocation per exit leg</div>
            </div>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Exit Time</th>
                  <th className="num">Exit Qty</th>
                  <th className="num">Exit Price</th>
                  <th className="num">Cost Basis / Sh</th>
                  <th className="num">Gross P&L</th>
                  <th className="num">Alloc Charges</th>
                  <th className="num">Net P&L</th>
                  <th className="num">Remaining Qty</th>
                  <th className="num">Remaining Cost</th>
                </tr>
              </thead>
              <tbody>
                {computed.partialExits.map((pe) => (
                  <tr key={pe.transactionId}>
                    <td>{formatDateTimeIST(pe.transactionTime)}</td>
                    <td className="num">{pe.quantity}</td>
                    <td className="num">{formatINR(pe.executionPrice)}</td>
                    <td className="num">{formatINR(pe.costBasisPerShare)}</td>
                    <td className={`num ${pe.grossPnl >= 0 ? 'text-profit' : 'text-loss'}`}>
                      {formatINR(pe.grossPnl, true)}
                    </td>
                    <td className="num">{formatINR(pe.allocatedCharges)}</td>
                    <td className={`num ${pe.netPnl >= 0 ? 'text-profit' : 'text-loss'}`} style={{ fontWeight: 700 }}>
                      {formatINR(pe.netPnl, true)}
                    </td>
                    <td className="num">{pe.remainingQtyAfter}</td>
                    <td className="num">{formatINR(pe.remainingCostBasisAfter)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Associated Documents & Notes */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h3>Associated Documents & Screenshots ({linkedDocuments.length})</h3>
              <div className="card-subtitle">Private contract notes, statements & chart screenshots</div>
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowUploadDoc(true)}>
              <FileUp size={14} /> Upload & Link
            </button>
          </div>
          <div className="card-body">
            {unlinkedDocuments.length > 0 && (
              <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
                <select
                  className="select"
                  value={linkDocId}
                  onChange={(e) => setLinkDocId(e.target.value)}
                >
                  <option value="">Link an existing uploaded document...</option>
                  {unlinkedDocuments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title} ({d.file_name})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={!linkDocId}
                  onClick={() => void handleLinkExisting()}
                >
                  <Link2 size={14} /> Link
                </button>
              </div>
            )}

            {linkedDocuments.length === 0 ? (
              <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                No documents attached to this trade yet.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {linkedDocuments.map((doc) => (
                  <div
                    key={doc.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 12px',
                      borderRadius: 8,
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{doc.title}</div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        {doc.category} · {doc.file_name}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="btn-icon"
                        title="Preview Document"
                        onClick={() => setPreviewDoc(doc)}
                      >
                        <Eye size={14} />
                      </button>
                      <button
                        type="button"
                        className="btn-icon"
                        title="Unlink from trade"
                        onClick={() => void handleUnlinkDoc(doc.id)}
                      >
                        <Unlink size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3>Trading Notes & Psychology Observations</h3>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                ENTRY REASONING
              </div>
              <div style={{ fontSize: '0.86rem', marginTop: 3 }}>
                {trade.entry_reasoning || '—'}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                EXIT REASONING
              </div>
              <div style={{ fontSize: '0.86rem', marginTop: 3 }}>
                {trade.exit_reasoning || '—'}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                GENERAL NOTES
              </div>
              <div style={{ fontSize: '0.86rem', marginTop: 3 }}>{trade.notes || '—'}</div>
            </div>
            {tradeJournalNotes.length > 0 && (
              <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 10 }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>
                  LINKED PSYCHOLOGY ENTRIES ({tradeJournalNotes.length})
                </div>
                {tradeJournalNotes.map((j) => (
                  <div
                    key={j.id}
                    style={{
                      padding: 8,
                      borderRadius: 6,
                      background: 'var(--bg-elevated)',
                      fontSize: '0.82rem',
                      marginBottom: 6,
                    }}
                  >
                    <strong>{formatDateIST(j.journal_date)}</strong> · Before:{' '}
                    {j.emotion_before || '—'} · After: {j.emotion_after || '—'} · Discipline:{' '}
                    {j.discipline_score ?? '—'}/10
                    {j.lessons_learned && <div style={{ marginTop: 3 }}>{j.lessons_learned}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <TradeFormModal
        open={showEditTrade}
        onClose={() => setShowEditTrade(false)}
        editingTrade={trade}
      />

      <ExecutionFormModal
        open={showExecModal}
        onClose={() => setShowExecModal(false)}
        trade={trade}
        tradeTransactions={transactions}
        editingExecution={editingExec}
      />

      <DocumentUploadModal
        open={showUploadDoc}
        onClose={() => setShowUploadDoc(false)}
        defaultTradeId={trade.id}
      />

      <DocumentPreviewModal document={previewDoc} onClose={() => setPreviewDoc(null)} />

      <ConfirmDialog
        open={Boolean(deletingExec)}
        title="Delete Execution"
        message="Remove this execution from the ledger? Trade quantities and P&L will be recalculated immediately."
        confirmLabel="Delete Execution"
        danger
        onConfirm={async () => {
          if (!user?.id || !deletingExec) return;
          await deleteExecution(user.id, trade, transactions, deletingExec.id);
          setDeletingExec(null);
          showToast('Execution deleted', 'success');
          await refreshAll();
        }}
        onCancel={() => setDeletingExec(null)}
      />

      <ConfirmDialog
        open={confirmDeleteTrade}
        title="Delete Entire Trade"
        message={`Delete ${trade.trade_code} (${trade.symbol}) and all executions?`}
        confirmLabel="Delete Trade"
        danger
        onConfirm={async () => {
          if (!user?.id) return;
          await deleteTrade(user.id, trade.id);
          showToast('Trade deleted', 'success');
          await refreshAll();
          navigate('/journal');
        }}
        onCancel={() => setConfirmDeleteTrade(false)}
      />
    </div>
  );
}
