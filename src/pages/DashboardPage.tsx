import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Briefcase,
  FileSpreadsheet,
  Plus,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CategoryBarChart,
  EquityCurveChart,
  PnlBarChart,
  WinLossPieChart,
} from '../components/charts/FinancialCharts';
import { TradeFormModal } from '../components/trades/TradeFormModal';
import { DateRangeFilter } from '../components/ui/DateRangeFilter';
import { EmptyState } from '../components/ui/EmptyState';
import { DashboardSkeleton } from '../components/ui/Skeleton';
import { StatCard } from '../components/ui/StatCard';
import {
  buildEquityCurve,
  computePerformanceMetrics,
  groupPerformanceByStrategy,
  groupPerformanceByStyle,
  groupPnlByPeriod,
} from '../engine/metrics';
import { computeRiskUtilization } from '../engine/risk';
import { useTradingData } from '../hooks/useTradingData';
import {
  formatDateIST,
  formatINR,
  formatPct,
  getDateRangeForPreset,
} from '../lib/formatters';
import type { DateRangeFilterValue } from '../types/domain';

export function DashboardPage() {
  const {
    loading,
    error,
    computedTrades,
    positions,
    strategies,
    documents,
    watchlistItems,
    journalEntries,
    riskSettings,
    userSettings,
  } = useTradingData();

  const fyStartMonth = userSettings?.fy_start_month ?? 4;
  const [dateFilter, setDateFilter] = useState<DateRangeFilterValue>(() =>
    getDateRangeForPreset('ALL_TIME', new Date(), fyStartMonth),
  );
  const [showNewTrade, setShowNewTrade] = useState(false);

  const filteredTrades = useMemo(() => {
    return computedTrades.filter(
      (ct) =>
        ct.trade.trade_date >= dateFilter.startDate &&
        ct.trade.trade_date <= dateFilter.endDate,
    );
  }, [computedTrades, dateFilter]);

  const totalCapital = riskSettings?.total_trading_capital ?? 500000;
  const filteredMetrics = useMemo(
    () => computePerformanceMetrics(filteredTrades, totalCapital),
    [filteredTrades, totalCapital],
  );

  // Period-specific P&L KPIs (always computed against actual records for Today / This Month / Current FY)
  const todayRange = useMemo(() => getDateRangeForPreset('TODAY', new Date(), fyStartMonth), [fyStartMonth]);
  const monthRange = useMemo(() => getDateRangeForPreset('THIS_MONTH', new Date(), fyStartMonth), [fyStartMonth]);
  const fyRange = useMemo(() => getDateRangeForPreset('CURRENT_FY', new Date(), fyStartMonth), [fyStartMonth]);

  const todayPnl = useMemo(
    () =>
      computePerformanceMetrics(
        computedTrades.filter(
          (t) => t.trade.trade_date >= todayRange.startDate && t.trade.trade_date <= todayRange.endDate,
        ),
      ).netRealizedPnl,
    [computedTrades, todayRange],
  );
  const monthPnl = useMemo(
    () =>
      computePerformanceMetrics(
        computedTrades.filter(
          (t) => t.trade.trade_date >= monthRange.startDate && t.trade.trade_date <= monthRange.endDate,
        ),
      ).netRealizedPnl,
    [computedTrades, monthRange],
  );
  const fyPnl = useMemo(
    () =>
      computePerformanceMetrics(
        computedTrades.filter(
          (t) => t.trade.trade_date >= fyRange.startDate && t.trade.trade_date <= fyRange.endDate,
        ),
      ).netRealizedPnl,
    [computedTrades, fyRange],
  );

  const openPositionsCount = useMemo(
    () => positions.filter((p) => p.status === 'OPEN').length,
    [positions],
  );

  const dailyChartData = useMemo(
    () => groupPnlByPeriod(filteredTrades, 'DAILY', fyStartMonth),
    [filteredTrades, fyStartMonth],
  );
  const monthlyChartData = useMemo(
    () => groupPnlByPeriod(filteredTrades, 'MONTHLY', fyStartMonth),
    [filteredTrades, fyStartMonth],
  );
  const equityCurve = useMemo(
    () => buildEquityCurve(filteredTrades, totalCapital),
    [filteredTrades, totalCapital],
  );
  const styleBreakdown = useMemo(() => groupPerformanceByStyle(filteredTrades), [filteredTrades]);
  const strategyBreakdown = useMemo(
    () => groupPerformanceByStrategy(filteredTrades, strategies),
    [filteredTrades, strategies],
  );

  const riskSummary = useMemo(
    () => computeRiskUtilization(computedTrades, riskSettings),
    [computedTrades, riskSettings],
  );

  const plannedWatchlist = useMemo(
    () => watchlistItems.filter((w) => w.status === 'WATCHING' || w.status === 'READY').slice(0, 5),
    [watchlistItems],
  );

  if (loading) return <DashboardSkeleton />;

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Portfolio & Trading Overview</h2>
          <p>All metrics computed strictly from your verified NSE/BSE equity ledger.</p>
        </div>
        <div className="page-actions">
          <DateRangeFilter value={dateFilter} onChange={setDateFilter} fyStartMonth={fyStartMonth} />
          <button type="button" className="btn btn-primary" onClick={() => setShowNewTrade(true)}>
            <Plus size={16} /> Record Trade
          </button>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      {riskSummary.warnings.map((w) => (
        <div key={w.code} className={`alert ${w.severity === 'danger' ? 'alert-danger' : 'alert-warning'}`}>
          <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>{w.message}</div>
        </div>
      ))}

      {/* Primary Capital & P&L KPIs */}
      <div className="kpi-grid-dense">
        <StatCard
          label="Total Trading Capital"
          value={formatINR(totalCapital)}
          subtext={`Exposure: ${riskSummary.capitalUtilizationPct}%`}
          icon={<Wallet size={16} />}
        />
        <StatCard
          label="Net Realized P&L"
          value={formatINR(filteredMetrics.netRealizedPnl, true)}
          tone={filteredMetrics.netRealizedPnl >= 0 ? 'profit' : 'loss'}
          subtext={`Gross: ${formatINR(filteredMetrics.grossRealizedPnl, true)}`}
          icon={<TrendingUp size={16} />}
        />
        <StatCard
          label="Total Unrealized P&L"
          value={formatINR(filteredMetrics.totalUnrealizedPnl, true)}
          tone={filteredMetrics.totalUnrealizedPnl >= 0 ? 'profit' : 'loss'}
          subtext={`${openPositionsCount} open position(s)`}
          icon={<Briefcase size={16} />}
        />
        <StatCard
          label="Today's P&L"
          value={formatINR(todayPnl, true)}
          tone={todayPnl >= 0 ? 'profit' : 'loss'}
          subtext="IST today"
        />
        <StatCard
          label="Current Month P&L"
          value={formatINR(monthPnl, true)}
          tone={monthPnl >= 0 ? 'profit' : 'loss'}
          subtext="Month-to-date"
        />
        <StatCard
          label="Financial-Year P&L"
          value={formatINR(fyPnl, true)}
          tone={fyPnl >= 0 ? 'profit' : 'loss'}
          subtext="Apr – Mar"
        />
        <StatCard
          label="Total Trades"
          value={String(filteredMetrics.totalTrades)}
          subtext={`${filteredMetrics.closedTrades} closed · ${filteredMetrics.openTrades + filteredMetrics.partialTrades} open`}
          icon={<Activity size={16} />}
        />
        <StatCard
          label="Win Rate (Closed)"
          value={formatPct(filteredMetrics.winRatePct)}
          tone={filteredMetrics.winRatePct >= 50 ? 'profit' : 'neutral'}
          subtext={`${filteredMetrics.winningTrades}W / ${filteredMetrics.losingTrades}L`}
        />
        <StatCard
          label="Winning Trades"
          value={String(filteredMetrics.winningTrades)}
          tone="profit"
          subtext={`Avg: ${formatINR(filteredMetrics.averageWinner, true)}`}
        />
        <StatCard
          label="Losing Trades"
          value={String(filteredMetrics.losingTrades)}
          tone="loss"
          subtext={`Avg: ${formatINR(filteredMetrics.averageLoser)}`}
        />
        <StatCard
          label="Profit Factor"
          value={filteredMetrics.profitFactor === null ? '∞' : String(filteredMetrics.profitFactor)}
          tone={(filteredMetrics.profitFactor ?? 2) >= 1.5 ? 'profit' : 'neutral'}
          subtext={`Expectancy: ${formatINR(filteredMetrics.expectancy, true)}`}
        />
        <StatCard
          label="Largest Winner / Loser"
          value={formatINR(filteredMetrics.largestWinner, true)}
          tone="profit"
          subtext={`Worst: ${formatINR(filteredMetrics.largestLoser)}`}
        />
        <StatCard
          label="Open Positions"
          value={String(openPositionsCount)}
          subtext={`Open Capital: ${formatINR(riskSummary.openExposureAmount)}`}
        />
        <StatCard
          label="Total Charges"
          value={formatINR(filteredMetrics.totalCharges)}
          subtext="Brokerage, STT & Taxes"
        />
      </div>

      {/* 6 Required Charts */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h3>Cumulative Equity Curve</h3>
              <div className="card-subtitle">Realized net P&L progression</div>
            </div>
          </div>
          <div className="card-body">
            <EquityCurveChart data={equityCurve} />
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h3>Daily Net P&L</h3>
              <div className="card-subtitle">Day-by-day realized equity P&L</div>
            </div>
          </div>
          <div className="card-body">
            <PnlBarChart data={dailyChartData} />
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h3>Monthly Net P&L</h3>
              <div className="card-subtitle">Month-wise aggregated performance</div>
            </div>
          </div>
          <div className="card-body">
            <PnlBarChart data={monthlyChartData} />
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h3>Win / Loss Distribution</h3>
              <div className="card-subtitle">Closed trades only</div>
            </div>
          </div>
          <div className="card-body">
            <WinLossPieChart
              wins={filteredMetrics.winningTrades}
              losses={filteredMetrics.losingTrades}
              breakeven={filteredMetrics.breakevenTrades}
            />
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h3>Trading Style Performance</h3>
              <div className="card-subtitle">Intraday vs Swing vs Positional</div>
            </div>
          </div>
          <div className="card-body">
            <CategoryBarChart data={styleBreakdown} />
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h3>Strategy Performance</h3>
              <div className="card-subtitle">Net realized P&L by strategy</div>
            </div>
          </div>
          <div className="card-body">
            <CategoryBarChart data={strategyBreakdown} />
          </div>
        </div>
      </div>

      {/* 4 Summary Activity Panels */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3>Recent Trades</h3>
            <Link to="/journal" className="btn btn-ghost btn-sm">
              View All <ArrowUpRight size={14} />
            </Link>
          </div>
          <div className="card-body" style={{ padding: 0 }}>
            {computedTrades.length === 0 ? (
              <EmptyState
                icon={<TrendingUp size={20} />}
                title="No trades recorded yet"
                description="Record your first NSE/BSE equity trade or import a CSV/XLSX broker statement."
                action={
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowNewTrade(true)}>
                    Add First Trade
                  </button>
                }
              />
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Trade</th>
                      <th>Symbol</th>
                      <th>Style</th>
                      <th className="num">Net P&L</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {computedTrades.slice(0, 6).map((ct) => (
                      <tr key={ct.trade.id}>
                        <td className="mono">
                          <Link to={`/journal/${ct.trade.id}`}>{ct.trade.trade_code}</Link>
                        </td>
                        <td>
                          <strong>{ct.trade.symbol}</strong>{' '}
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                            {ct.trade.exchange}
                          </span>
                        </td>
                        <td>{ct.trade.trading_style}</td>
                        <td className={`num ${ct.netRealizedPnl >= 0 ? 'text-profit' : 'text-loss'}`}>
                          {formatINR(ct.netRealizedPnl, true)}
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              ct.derivedStatus === 'CLOSED'
                                ? 'badge-neutral'
                                : ct.derivedStatus === 'PARTIAL'
                                  ? 'badge-warning'
                                  : 'badge-info'
                            }`}
                          >
                            {ct.derivedStatus}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3>Recently Uploaded Statements</h3>
            <Link to="/statements" className="btn btn-ghost btn-sm">
              Manage <ArrowUpRight size={14} />
            </Link>
          </div>
          <div className="card-body" style={{ padding: 0 }}>
            {documents.length === 0 ? (
              <EmptyState
                icon={<FileSpreadsheet size={20} />}
                title="No statements uploaded"
                description="Upload contract notes, tradebooks, or P&L statements in private storage."
              />
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Category</th>
                      <th>Date</th>
                      <th>Import</th>
                    </tr>
                  </thead>
                  <tbody>
                    {documents.slice(0, 5).map((doc) => (
                      <tr key={doc.id}>
                        <td>{doc.title}</td>
                        <td>{doc.category.replace('_', ' ')}</td>
                        <td>{formatDateIST(doc.statement_date)}</td>
                        <td>
                          <span className="badge badge-neutral">{doc.import_status}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3>Upcoming Watchlist Setups</h3>
            <Link to="/watchlist" className="btn btn-ghost btn-sm">
              Watchlist <ArrowUpRight size={14} />
            </Link>
          </div>
          <div className="card-body" style={{ padding: 0 }}>
            {plannedWatchlist.length === 0 ? (
              <EmptyState
                icon={<Activity size={20} />}
                title="Watchlist is empty"
                description="Add stocks you are tracking with planned entry, target, and stop-loss."
              />
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Symbol</th>
                      <th className="num">Entry</th>
                      <th className="num">Stop-Loss</th>
                      <th className="num">Target</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {plannedWatchlist.map((w) => (
                      <tr key={w.id}>
                        <td>
                          <strong>{w.symbol}</strong> ({w.exchange})
                        </td>
                        <td className="num">{formatINR(w.planned_entry)}</td>
                        <td className="num">{formatINR(w.planned_stop_loss)}</td>
                        <td className="num">{formatINR(w.planned_target)}</td>
                        <td>
                          <span className={`badge ${w.status === 'READY' ? 'badge-profit' : 'badge-info'}`}>
                            {w.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3>Recent Psychology & Journal Notes</h3>
            <Link to="/psychology" className="btn btn-ghost btn-sm">
              Journal <ArrowUpRight size={14} />
            </Link>
          </div>
          <div className="card-body">
            {journalEntries.length === 0 ? (
              <EmptyState
                icon={<Activity size={20} />}
                title="No psychology notes yet"
                description="Log pre-market views, emotions, discipline scores, and lessons learned."
              />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {journalEntries.slice(0, 4).map((j) => (
                  <div
                    key={j.id}
                    style={{
                      padding: 10,
                      borderRadius: 8,
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: 4 }}>
                      <strong>{formatDateIST(j.journal_date)}</strong>
                      <span className={`badge ${j.followed_plan ? 'badge-profit' : 'badge-warning'}`}>
                        Discipline: {j.discipline_score ?? '—'}/10
                      </span>
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                      {j.lessons_learned || j.daily_reflection || j.pre_market_view || 'No reflection note'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <TradeFormModal open={showNewTrade} onClose={() => setShowNewTrade(false)} />
    </div>
  );
}
