import { ArrowRightCircle, Edit2, Eye, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { TradeFormModal, type TradePrefill } from '../components/trades/TradeFormModal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { EXCHANGES, WATCHLIST_STATUSES } from '../constants/market';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useTradingData } from '../hooks/useTradingData';
import { formatINR } from '../lib/formatters';
import {
  createWatchlist,
  deleteWatchlistItem,
  upsertWatchlistItem,
} from '../services/watchlistService';
import type { Exchange, WatchlistItem, WatchlistItemStatus } from '../types/domain';

export function WatchlistPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { watchlists, watchlistItems, strategies, refreshAll } = useTradingData();

  const [activeListId, setActiveListId] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const [newListOpen, setNewListOpen] = useState(false);
  const [newListName, setNewListName] = useState('');

  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<WatchlistItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<WatchlistItem | null>(null);

  const [convertingItem, setConvertingItem] = useState<WatchlistItem | null>(null);
  const [tradePrefill, setTradePrefill] = useState<TradePrefill | null>(null);

  // Item form fields
  const [watchlistId, setWatchlistId] = useState('');
  const [stockName, setStockName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [exchange, setExchange] = useState<Exchange>('NSE');
  const [plannedEntry, setPlannedEntry] = useState('');
  const [plannedTarget, setPlannedTarget] = useState('');
  const [plannedSl, setPlannedSl] = useState('');
  const [strategyId, setStrategyId] = useState('');
  const [status, setStatus] = useState<WatchlistItemStatus>('WATCHING');
  const [researchNotes, setResearchNotes] = useState('');
  const [techObs, setTechObs] = useState('');
  const [saving, setSaving] = useState(false);

  const effectiveListId = activeListId || watchlists[0]?.id || '';
  const strategyMap = useMemo(() => new Map(strategies.map((s) => [s.id, s.name])), [strategies]);

  const filteredItems = useMemo(() => {
    return watchlistItems.filter((item) => {
      if (effectiveListId && item.watchlist_id !== effectiveListId) return false;
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      return true;
    });
  }, [watchlistItems, effectiveListId, statusFilter]);

  const openItemModal = (item?: WatchlistItem) => {
    if (item) {
      setEditingItem(item);
      setWatchlistId(item.watchlist_id);
      setStockName(item.stock_name);
      setSymbol(item.symbol);
      setExchange(item.exchange);
      setPlannedEntry(item.planned_entry !== null ? String(item.planned_entry) : '');
      setPlannedTarget(item.planned_target !== null ? String(item.planned_target) : '');
      setPlannedSl(item.planned_stop_loss !== null ? String(item.planned_stop_loss) : '');
      setStrategyId(item.strategy_id ?? '');
      setStatus(item.status);
      setResearchNotes(item.research_notes ?? '');
      setTechObs(item.technical_observations ?? '');
    } else {
      setEditingItem(null);
      setWatchlistId(effectiveListId);
      setStockName('');
      setSymbol('');
      setExchange('NSE');
      setPlannedEntry('');
      setPlannedTarget('');
      setPlannedSl('');
      setStrategyId('');
      setStatus('WATCHING');
      setResearchNotes('');
      setTechObs('');
    }
    setItemModalOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id || !watchlistId) return;
    setSaving(true);
    try {
      await upsertWatchlistItem(
        user.id,
        {
          watchlist_id: watchlistId,
          stock_name: stockName.trim(),
          symbol: symbol.trim().toUpperCase(),
          exchange,
          planned_entry: plannedEntry ? Number(plannedEntry) : null,
          planned_target: plannedTarget ? Number(plannedTarget) : null,
          planned_stop_loss: plannedSl ? Number(plannedSl) : null,
          strategy_id: strategyId || null,
          research_notes: researchNotes.trim() || null,
          technical_observations: techObs.trim() || null,
          status,
          executed_trade_id: editingItem?.executed_trade_id ?? null,
        },
        editingItem?.id,
      );
      showToast(editingItem ? 'Watchlist item updated' : 'Added to watchlist', 'success');
      setItemModalOpen(false);
      await refreshAll();
    } catch (err) {
      showToast('Save failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateWatchlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id || !newListName.trim()) return;
    try {
      const wl = await createWatchlist(user.id, newListName.trim());
      setActiveListId(wl.id);
      setNewListName('');
      setNewListOpen(false);
      showToast('Watchlist created', 'success', wl.name);
      await refreshAll();
    } catch (err) {
      showToast('Failed to create watchlist', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const handleMoveToTrade = (item: WatchlistItem) => {
    setConvertingItem(item);
    setTradePrefill({
      stock_name: item.stock_name,
      symbol: item.symbol,
      exchange: item.exchange,
      stop_loss: item.planned_stop_loss,
      target_price: item.planned_target,
      strategy_id: item.strategy_id,
      entry_reasoning: item.technical_observations ?? item.research_notes,
      notes: `Moved from Watchlist (${item.symbol})`,
    });
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Equity Watchlists</h2>
          <p>Plan setups, track technical levels, and move ready setups directly into your journal.</p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setNewListOpen(true)}>
            <Plus size={14} /> New Watchlist
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!effectiveListId}
            onClick={() => openItemModal()}
          >
            <Plus size={16} /> Add Stock
          </button>
        </div>
      </div>

      <div className="tabs-bar" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {watchlists.map((wl) => (
            <button
              key={wl.id}
              type="button"
              className={`tab-btn ${effectiveListId === wl.id ? 'active' : ''}`}
              onClick={() => setActiveListId(wl.id)}
            >
              {wl.name}
            </button>
          ))}
        </div>
        <select
          className="select"
          style={{ width: 'auto', marginBottom: 6 }}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="ALL">All Statuses</option>
          {WATCHLIST_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      <div className="card">
        {filteredItems.length === 0 ? (
          <EmptyState
            icon={<Eye size={22} />}
            title="No stocks in this watchlist"
            description="Add Indian equities you are monitoring with planned entry, stop-loss, and target."
            action={
              <button type="button" className="btn btn-primary btn-sm" onClick={() => openItemModal()}>
                Add Stock
              </button>
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Stock</th>
                  <th>Exch</th>
                  <th className="num">Entry</th>
                  <th className="num">Stop-Loss</th>
                  <th className="num">Target</th>
                  <th>Strategy</th>
                  <th>Status</th>
                  <th>Notes</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.symbol}</strong>
                      <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                        {item.stock_name}
                      </div>
                    </td>
                    <td>{item.exchange}</td>
                    <td className="num">{formatINR(item.planned_entry)}</td>
                    <td className="num text-loss">{formatINR(item.planned_stop_loss)}</td>
                    <td className="num text-profit">{formatINR(item.planned_target)}</td>
                    <td>{item.strategy_id ? (strategyMap.get(item.strategy_id) ?? '—') : '—'}</td>
                    <td>
                      <span
                        className={`badge ${
                          item.status === 'READY'
                            ? 'badge-profit'
                            : item.status === 'EXECUTED'
                              ? 'badge-info'
                              : item.status === 'REMOVED'
                                ? 'badge-neutral'
                                : 'badge-warning'
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td style={{ maxWidth: 220, fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      {item.technical_observations || item.research_notes || '—'}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 5 }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          title="Move into Trade Entry Form"
                          onClick={() => handleMoveToTrade(item)}
                        >
                          <ArrowRightCircle size={13} /> Trade
                        </button>
                        <button
                          type="button"
                          className="btn-icon"
                          onClick={() => openItemModal(item)}
                        >
                          <Edit2 size={13} />
                        </button>
                        <button
                          type="button"
                          className="btn-icon"
                          onClick={() => setDeletingItem(item)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Watchlist Item Modal */}
      <Modal
        open={itemModalOpen}
        onClose={() => setItemModalOpen(false)}
        title={editingItem ? `Edit ${editingItem.symbol}` : 'Add Stock to Watchlist'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setItemModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="wl-item-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Item'}
            </button>
          </>
        }
      >
        <form id="wl-item-form" onSubmit={(e) => void handleSaveItem(e)} className="form-grid">
          <div className="field">
            <label>Watchlist</label>
            <select className="select" value={watchlistId} onChange={(e) => setWatchlistId(e.target.value)}>
              {watchlists.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Status</label>
            <select
              className="select"
              value={status}
              onChange={(e) => setStatus(e.target.value as WatchlistItemStatus)}
            >
              {WATCHLIST_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Symbol *</label>
            <input
              type="text"
              className="input"
              required
              value={symbol}
              onChange={(e) => setSymbol(e.target.value.toUpperCase())}
            />
          </div>
          <div className="field">
            <label>Stock Name *</label>
            <input
              type="text"
              className="input"
              required
              value={stockName}
              onChange={(e) => setStockName(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Exchange</label>
            <select
              className="select"
              value={exchange}
              onChange={(e) => setExchange(e.target.value as Exchange)}
            >
              {EXCHANGES.map((ex) => (
                <option key={ex.value} value={ex.value}>{ex.value}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Strategy</label>
            <select className="select" value={strategyId} onChange={(e) => setStrategyId(e.target.value)}>
              <option value="">Unassigned</option>
              {strategies.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Planned Entry (₹)</label>
            <input type="number" step="0.05" className="input" value={plannedEntry} onChange={(e) => setPlannedEntry(e.target.value)} />
          </div>
          <div className="field">
            <label>Planned Stop-Loss (₹)</label>
            <input type="number" step="0.05" className="input" value={plannedSl} onChange={(e) => setPlannedSl(e.target.value)} />
          </div>
          <div className="field">
            <label>Planned Target (₹)</label>
            <input type="number" step="0.05" className="input" value={plannedTarget} onChange={(e) => setPlannedTarget(e.target.value)} />
          </div>
          <div className="field full-span">
            <label>Technical Observations</label>
            <textarea className="textarea" value={techObs} onChange={(e) => setTechObs(e.target.value)} />
          </div>
          <div className="field full-span">
            <label>Research Notes</label>
            <textarea className="textarea" value={researchNotes} onChange={(e) => setResearchNotes(e.target.value)} />
          </div>
        </form>
      </Modal>

      {/* New Watchlist Modal */}
      <Modal
        open={newListOpen}
        onClose={() => setNewListOpen(false)}
        title="Create New Watchlist"
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setNewListOpen(false)}>Cancel</button>
            <button type="submit" form="new-wl-form" className="btn btn-primary">Create</button>
          </>
        }
      >
        <form id="new-wl-form" onSubmit={(e) => void handleCreateWatchlist(e)}>
          <div className="field">
            <label>Watchlist Name *</label>
            <input
              type="text"
              className="input"
              required
              placeholder="e.g. Swing Breakouts, Q3 Earnings"
              value={newListName}
              onChange={(e) => setNewListName(e.target.value)}
            />
          </div>
        </form>
      </Modal>

      <TradeFormModal
        open={Boolean(tradePrefill)}
        onClose={() => {
          setTradePrefill(null);
          setConvertingItem(null);
        }}
        prefill={tradePrefill}
        onSaved={async (createdTrade) => {
          if (user?.id && convertingItem) {
            await upsertWatchlistItem(
              user.id,
              {
                watchlist_id: convertingItem.watchlist_id,
                stock_name: convertingItem.stock_name,
                symbol: convertingItem.symbol,
                exchange: convertingItem.exchange,
                planned_entry: convertingItem.planned_entry,
                planned_target: convertingItem.planned_target,
                planned_stop_loss: convertingItem.planned_stop_loss,
                strategy_id: convertingItem.strategy_id,
                research_notes: convertingItem.research_notes,
                technical_observations: convertingItem.technical_observations,
                status: 'EXECUTED',
                executed_trade_id: createdTrade.id,
              },
              convertingItem.id,
            );
            await refreshAll();
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingItem)}
        title="Remove Watchlist Item"
        message={`Delete ${deletingItem?.symbol} from watchlist?`}
        confirmLabel="Delete"
        danger
        onConfirm={async () => {
          if (!user?.id || !deletingItem) return;
          await deleteWatchlistItem(user.id, deletingItem.id);
          setDeletingItem(null);
          showToast('Item removed', 'success');
          await refreshAll();
        }}
        onCancel={() => setDeletingItem(null)}
      />
    </div>
  );
}
