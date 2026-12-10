import type { ColumnDef } from '@tanstack/react-table';
import { BookOpen, Download, Edit2, Eye, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { TradeFormModal } from '../components/trades/TradeFormModal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { DataTable } from '../components/ui/DataTable';
import { DateRangeFilter } from '../components/ui/DateRangeFilter';
import { EmptyState } from '../components/ui/EmptyState';
import { TableSkeleton } from '../components/ui/Skeleton';
import type { ComputedTrade } from '../engine/executions';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useTradingData } from '../hooks/useTradingData';
import { formatDateIST, formatINR, getDateRangeForPreset } from '../lib/formatters';
import { buildReportData, exportReportFile } from '../services/reportExportService';
import { deleteTrade } from '../services/tradesService';
import type { DateRangeFilterValue, Trade } from '../types/domain';

export function TradingJournalPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();
  const { loading, computedTrades, strategies, journalEntries, userSettings, refreshAll } =
    useTradingData();

  const fyStartMonth = userSettings?.fy_start_month ?? 4;
  const [dateFilter, setDateFilter] = useState<DateRangeFilterValue>(() =>
    getDateRangeForPreset('ALL_TIME', new Date(), fyStartMonth),
  );
  const [exchangeFilter, setExchangeFilter] = useState<string>('ALL');
  const [styleFilter, setStyleFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [strategyFilter, setStrategyFilter] = useState<string>('ALL');

  const [showTradeModal, setShowTradeModal] = useState(false);
  const [editingTrade, setEditingTrade] = useState<Trade | null>(null);
  const [deletingTrade, setDeletingTrade] = useState<Trade | null>(null);
  const [deleting, setDeleting] = useState(false);

  const strategyMap = useMemo(() => new Map(strategies.map((s) => [s.id, s.name])), [strategies]);

  const filteredTrades = useMemo(() => {
    return computedTrades.filter((ct) => {
      if (ct.trade.trade_date < dateFilter.startDate || ct.trade.trade_date > dateFilter.endDate) {
        return false;
      }
      if (exchangeFilter !== 'ALL' && ct.trade.exchange !== exchangeFilter) return false;
      if (styleFilter !== 'ALL' && ct.trade.trading_style !== styleFilter) return false;
      if (statusFilter !== 'ALL' && ct.derivedStatus !== statusFilter) return false;
      if (strategyFilter !== 'ALL' && (ct.trade.strategy_id ?? 'NONE') !== strategyFilter) {
        return false;
      }
      return true;
    });
  }, [computedTrades, dateFilter, exchangeFilter, styleFilter, statusFilter, strategyFilter]);

  const handleDelete = async () => {
    if (!user?.id || !deletingTrade) return;
    setDeleting(true);
    try {
      await deleteTrade(user.id, deletingTrade.id);
      showToast('Trade deleted', 'success', deletingTrade.trade_code);
      setDeletingTrade(null);
      await refreshAll();
    } catch (err) {
      showToast('Delete failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = async (format: 'CSV' | 'XLSX') => {
    const report = buildReportData(
      'COMPLETE_HISTORY',
      filteredTrades,
      strategies,
      journalEntries,
      `${dateFilter.startDate} to ${dateFilter.endDate}`,
      fyStartMonth,
    );
    await exportReportFile(report, format, `trading-journal-${dateFilter.startDate}`);
    showToast(`Exported ${format}`, 'success');
  };

  const columns = useMemo<ColumnDef<ComputedTrade, unknown>[]>(
    () => [
      {
        header: 'Trade ID',
        accessorFn: (r) => r.trade.trade_code,
        cell: ({ row }) => (
          <Link to={`/journal/${row.original.trade.id}`} className="mono" style={{ fontWeight: 600 }}>
            {row.original.trade.trade_code}
          </Link>
        ),
      },
      {
        header: 'Date',
        accessorFn: (r) => r.trade.trade_date,
        cell: ({ row }) => formatDateIST(row.original.trade.trade_date),
      },
      {
        header: 'Stock',
        accessorFn: (r) => `${r.trade.symbol} ${r.trade.stock_name}`,
        cell: ({ row }) => (
          <div>
            <strong>{row.original.trade.symbol}</strong>
            <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
              {row.original.trade.stock_name}
            </div>
          </div>
        ),
      },
      {
        header: 'Exch',
        accessorFn: (r) => r.trade.exchange,
      },
      {
        header: 'Style',
        accessorFn: (r) => r.trade.trading_style,
      },
      {
        header: 'Dir',
        accessorFn: (r) => r.trade.direction,
        cell: ({ row }) => (
          <span className={`badge ${row.original.trade.direction === 'LONG' ? 'badge-profit' : 'badge-warning'}`}>
            {row.original.trade.direction}
          </span>
        ),
      },
      {
        header: 'Qty',
        accessorFn: (r) => r.totalEntryQty,
        cell: ({ row }) => <div className="num">{row.original.totalEntryQty}</div>,
      },
      {
        header: 'Avg Entry',
        accessorFn: (r) => r.avgEntryPrice,
        cell: ({ row }) => (
          <div className="num">
            {row.original.avgEntryPrice > 0 ? formatINR(row.original.avgEntryPrice) : '—'}
          </div>
        ),
      },
      {
        header: 'Avg Exit',
        accessorFn: (r) => r.avgExitPrice ?? 0,
        cell: ({ row }) => <div className="num">{formatINR(row.original.avgExitPrice)}</div>,
      },
      {
        header: 'Gross P&L',
        accessorFn: (r) => r.grossRealizedPnl,
        cell: ({ row }) => (
          <div className={`num ${row.original.grossRealizedPnl >= 0 ? 'text-profit' : 'text-loss'}`}>
            {formatINR(row.original.grossRealizedPnl, true)}
          </div>
        ),
      },
      {
        header: 'Charges',
        accessorFn: (r) => r.totalCharges,
        cell: ({ row }) => <div className="num">{formatINR(row.original.totalCharges)}</div>,
      },
      {
        header: 'Net P&L',
        accessorFn: (r) => r.netRealizedPnl,
        cell: ({ row }) => (
          <div
            className={`num ${row.original.netRealizedPnl >= 0 ? 'text-profit' : 'text-loss'}`}
            style={{ fontWeight: 700 }}
          >
            {formatINR(row.original.netRealizedPnl, true)}
          </div>
        ),
      },
      {
        header: 'Status',
        accessorFn: (r) => r.derivedStatus,
        cell: ({ row }) => {
          const st = row.original.derivedStatus;
          return (
            <span
              className={`badge ${
                st === 'CLOSED' ? 'badge-neutral' : st === 'PARTIAL' ? 'badge-warning' : 'badge-info'
              }`}
            >
              {st}
            </span>
          );
        },
      },
      {
        header: 'Strategy',
        accessorFn: (r) =>
          r.trade.strategy_id ? (strategyMap.get(r.trade.strategy_id) ?? '—') : '—',
      },
      {
        header: 'Actions',
        enableSorting: false,
        cell: ({ row }) => (
          <div
            style={{ display: 'flex', gap: 5 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="btn-icon"
              title="View Trade Details"
              onClick={() => navigate(`/journal/${row.original.trade.id}`)}
            >
              <Eye size={14} />
            </button>
            <button
              type="button"
              className="btn-icon"
              title="Edit Trade"
              onClick={() => {
                setEditingTrade(row.original.trade);
                setShowTradeModal(true);
              }}
            >
              <Edit2 size={14} />
            </button>
            <button
              type="button"
              className="btn-icon"
              title="Delete Trade"
              onClick={() => setDeletingTrade(row.original.trade)}
            >
              <Trash2 size={14} />
            </button>
          </div>
        ),
      },
    ],
    [navigate, strategyMap],
  );

  if (loading) return <TableSkeleton rows={8} />;

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Equity Trading Journal</h2>
          <p>Logical trade ledger with multi-leg buy/sell executions and partial exits.</p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void handleExport('CSV')}>
            <Download size={14} /> CSV
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void handleExport('XLSX')}>
            <Download size={14} /> XLSX
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setEditingTrade(null);
              setShowTradeModal(true);
            }}
          >
            <Plus size={16} /> Record Trade
          </button>
        </div>
      </div>

      <DataTable
        data={filteredTrades}
        columns={columns}
        searchPlaceholder="Search symbol, stock name, trade ID..."
        onRowClick={(row) => navigate(`/journal/${row.trade.id}`)}
        toolbarRight={
          <>
            <DateRangeFilter value={dateFilter} onChange={setDateFilter} fyStartMonth={fyStartMonth} />
            <select
              className="select"
              style={{ width: 'auto' }}
              value={exchangeFilter}
              onChange={(e) => setExchangeFilter(e.target.value)}
            >
              <option value="ALL">All Exch</option>
              <option value="NSE">NSE</option>
              <option value="BSE">BSE</option>
            </select>
            <select
              className="select"
              style={{ width: 'auto' }}
              value={styleFilter}
              onChange={(e) => setStyleFilter(e.target.value)}
            >
              <option value="ALL">All Styles</option>
              <option value="INTRADAY">Intraday</option>
              <option value="SWING">Swing</option>
              <option value="POSITIONAL">Positional</option>
            </select>
            <select
              className="select"
              style={{ width: 'auto' }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">All Status</option>
              <option value="OPEN">Open</option>
              <option value="PARTIAL">Partial</option>
              <option value="CLOSED">Closed</option>
            </select>
            <select
              className="select"
              style={{ width: 'auto' }}
              value={strategyFilter}
              onChange={(e) => setStrategyFilter(e.target.value)}
            >
              <option value="ALL">All Strategies</option>
              <option value="NONE">Unassigned</option>
              {strategies.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </>
        }
        emptyState={
          <EmptyState
            icon={<BookOpen size={22} />}
            title="No trades match these filters"
            description="Record a new trade or adjust your date range and filters."
            action={
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setEditingTrade(null);
                  setShowTradeModal(true);
                }}
              >
                <Plus size={14} /> Record Trade
              </button>
            }
          />
        }
      />

      <TradeFormModal
        open={showTradeModal}
        onClose={() => setShowTradeModal(false)}
        editingTrade={editingTrade}
      />

      <ConfirmDialog
        open={Boolean(deletingTrade)}
        title="Delete Trade"
        message={`Are you sure you want to delete ${deletingTrade?.trade_code} (${deletingTrade?.symbol}) and all its executions? This action cannot be undone.`}
        confirmLabel="Delete Trade"
        danger
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeletingTrade(null)}
      />
    </div>
  );
}
