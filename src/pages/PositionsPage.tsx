import type { ColumnDef } from '@tanstack/react-table';
import { Briefcase, Edit3, Info } from 'lucide-react';
import { useMemo, useState } from 'react';
import { DataTable } from '../components/ui/DataTable';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { TableSkeleton } from '../components/ui/Skeleton';
import { StatCard } from '../components/ui/StatCard';
import type { ComputedPosition } from '../engine/executions';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useTradingData } from '../hooks/useTradingData';
import { formatDateTimeIST, formatINR } from '../lib/formatters';
import { upsertStockPrice } from '../services/settingsService';
import type { Exchange } from '../types/domain';

export function PositionsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { loading, positions, refreshAll } = useTradingData();

  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OPEN' | 'CLOSED'>('ALL');
  const [editingPos, setEditingPos] = useState<{
    symbol: string;
    exchange: Exchange;
    currentPrice: string;
    notes: string;
  } | null>(null);
  const [savingPrice, setSavingPrice] = useState(false);

  const filtered = useMemo(() => {
    if (statusFilter === 'ALL') return positions;
    return positions.filter((p) => p.status === statusFilter);
  }, [positions, statusFilter]);

  const openPositions = useMemo(() => positions.filter((p) => p.status === 'OPEN'), [positions]);
  const totalOpenCost = openPositions.reduce((s, p) => s + p.remainingCostBasis, 0);
  const totalUnrealized = openPositions.reduce((s, p) => s + (p.unrealizedPnl ?? 0), 0);
  const totalRealized = positions.reduce((s, p) => s + p.netRealizedPnl, 0);

  const handleSavePrice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id || !editingPos) return;
    const price = Number(editingPos.currentPrice);
    if (!Number.isFinite(price) || price < 0) {
      showToast('Enter a valid non-negative price', 'warning');
      return;
    }
    setSavingPrice(true);
    try {
      await upsertStockPrice(
        user.id,
        editingPos.symbol,
        editingPos.exchange,
        price,
        editingPos.notes || undefined,
      );
      showToast('Price updated', 'success', `${editingPos.symbol}: ${formatINR(price)}`);
      setEditingPos(null);
      await refreshAll();
    } catch (err) {
      showToast('Update failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingPrice(false);
    }
  };

  const columns = useMemo<ColumnDef<ComputedPosition, unknown>[]>(
    () => [
      {
        header: 'Stock / Symbol',
        accessorFn: (r) => `${r.symbol} ${r.stockName}`,
        cell: ({ row }) => (
          <div>
            <strong>{row.original.symbol}</strong>
            <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
              {row.original.stockName}
            </div>
          </div>
        ),
      },
      { header: 'Exch', accessorFn: (r) => r.exchange },
      {
        header: 'Net Qty',
        accessorFn: (r) => r.netQty,
        cell: ({ row }) => <div className="num">{row.original.netQty}</div>,
      },
      {
        header: 'Avg Buy',
        accessorFn: (r) => r.avgBuyPrice,
        cell: ({ row }) => <div className="num">{formatINR(row.original.avgBuyPrice)}</div>,
      },
      {
        header: 'Avg Sell',
        accessorFn: (r) => r.avgSellPrice ?? 0,
        cell: ({ row }) => <div className="num">{formatINR(row.original.avgSellPrice)}</div>,
      },
      {
        header: 'Remaining Cost',
        accessorFn: (r) => r.remainingCostBasis,
        cell: ({ row }) => <div className="num">{formatINR(row.original.remainingCostBasis)}</div>,
      },
      {
        header: 'Manual Price (Last Updated)',
        accessorFn: (r) => r.currentMarketPrice ?? 0,
        cell: ({ row }) => (
          <div>
            <div className="num" style={{ fontWeight: 600 }}>
              {row.original.currentMarketPrice !== null
                ? formatINR(row.original.currentMarketPrice)
                : 'Not Set'}
            </div>
            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textAlign: 'right' }}>
              {row.original.priceUpdatedAt
                ? `Updated ${formatDateTimeIST(row.original.priceUpdatedAt)}`
                : 'Manual input required'}
            </div>
          </div>
        ),
      },
      {
        header: 'Market Value',
        accessorFn: (r) => r.currentMarketValue ?? 0,
        cell: ({ row }) => <div className="num">{formatINR(row.original.currentMarketValue)}</div>,
      },
      {
        header: 'Realized P&L',
        accessorFn: (r) => r.netRealizedPnl,
        cell: ({ row }) => (
          <div className={`num ${row.original.netRealizedPnl >= 0 ? 'text-profit' : 'text-loss'}`}>
            {formatINR(row.original.netRealizedPnl, true)}
          </div>
        ),
      },
      {
        header: 'Unrealized P&L',
        accessorFn: (r) => r.unrealizedPnl ?? 0,
        cell: ({ row }) => {
          const val = row.original.unrealizedPnl;
          if (val === null) return <div className="num text-muted">Set Price</div>;
          return (
            <div className={`num ${val >= 0 ? 'text-profit' : 'text-loss'}`}>
              {formatINR(val, true)}
            </div>
          );
        },
      },
      {
        header: 'Status',
        accessorFn: (r) => r.status,
        cell: ({ row }) => (
          <span className={`badge ${row.original.status === 'OPEN' ? 'badge-info' : 'badge-neutral'}`}>
            {row.original.status}
          </span>
        ),
      },
      {
        header: 'Price',
        enableSorting: false,
        cell: ({ row }) => (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() =>
              setEditingPos({
                symbol: row.original.symbol,
                exchange: row.original.exchange,
                currentPrice:
                  row.original.currentMarketPrice !== null
                    ? String(row.original.currentMarketPrice)
                    : '',
                notes: '',
              })
            }
          >
            <Edit3 size={13} /> Update
          </button>
        ),
      },
    ],
    [],
  );

  if (loading) return <TableSkeleton rows={6} />;

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Open & Closed Positions</h2>
          <p>Symbol-level exposure, remaining cost basis, realized & manual unrealized P&L.</p>
        </div>
      </div>

      <div className="alert alert-info">
        <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          Market prices are manually configured in this zero-cost edition (no paid live market feed).
          The exact update timestamp is displayed for every price so stale figures are never mistaken
          for live quotes.
        </div>
      </div>

      <div className="kpi-grid">
        <StatCard label="Open Positions" value={String(openPositions.length)} />
        <StatCard label="Open Remaining Cost" value={formatINR(totalOpenCost)} />
        <StatCard
          label="Total Realized P&L"
          value={formatINR(totalRealized, true)}
          tone={totalRealized >= 0 ? 'profit' : 'loss'}
        />
        <StatCard
          label="Total Unrealized P&L"
          value={formatINR(totalUnrealized, true)}
          tone={totalUnrealized >= 0 ? 'profit' : 'loss'}
        />
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        searchPlaceholder="Search symbol or stock..."
        toolbarRight={
          <select
            className="select"
            style={{ width: 'auto' }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'OPEN' | 'CLOSED')}
          >
            <option value="ALL">All Positions</option>
            <option value="OPEN">Open Only</option>
            <option value="CLOSED">Closed Only</option>
          </select>
        }
        emptyState={
          <EmptyState
            icon={<Briefcase size={22} />}
            title="No positions found"
            description="Record equity trades with executions to track open and closed positions."
          />
        }
      />

      <Modal
        open={Boolean(editingPos)}
        onClose={() => setEditingPos(null)}
        title={`Update Manual Price — ${editingPos?.symbol ?? ''} (${editingPos?.exchange ?? ''})`}
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setEditingPos(null)}>
              Cancel
            </button>
            <button type="submit" form="price-form" className="btn btn-primary" disabled={savingPrice}>
              {savingPrice ? 'Saving...' : 'Save Price'}
            </button>
          </>
        }
      >
        <form id="price-form" onSubmit={(e) => void handleSavePrice(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="field">
            <label>Current Market Price (₹) *</label>
            <input
              type="number"
              step="0.05"
              min="0"
              className="input"
              required
              value={editingPos?.currentPrice ?? ''}
              onChange={(e) =>
                setEditingPos((prev) => (prev ? { ...prev, currentPrice: e.target.value } : null))
              }
            />
          </div>
          <div className="field">
            <label>Notes</label>
            <input
              type="text"
              className="input"
              placeholder="e.g. NSE closing price"
              value={editingPos?.notes ?? ''}
              onChange={(e) =>
                setEditingPos((prev) => (prev ? { ...prev, notes: e.target.value } : null))
              }
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
