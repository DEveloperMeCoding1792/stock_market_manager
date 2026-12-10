import { useMemo, useState } from 'react';
import { CategoryBarChart, PnlBarChart } from '../components/charts/FinancialCharts';
import { DateRangeFilter } from '../components/ui/DateRangeFilter';
import { StatCard } from '../components/ui/StatCard';
import {
  computePerformanceMetrics,
  groupPerformanceByStrategy,
  groupPerformanceByStyle,
  groupPerformanceBySymbol,
  groupPnlByPeriod,
} from '../engine/metrics';
import { computeRiskUtilization } from '../engine/risk';
import { useTradingData } from '../hooks/useTradingData';
import { formatINR, formatPct, getDateRangeForPreset } from '../lib/formatters';
import type { DateRangeFilterValue } from '../types/domain';

export function AnalyticsPage() {
  const { computedTrades, strategies, riskSettings, userSettings } = useTradingData();
  const fyStartMonth = userSettings?.fy_start_month ?? 4;

  const [dateFilter, setDateFilter] = useState<DateRangeFilterValue>(() =>
    getDateRangeForPreset('ALL_TIME', new Date(), fyStartMonth),
  );
  const [activeTab, setActiveTab] = useState<
    'OVERALL' | 'STRATEGY' | 'STOCK' | 'STYLE' | 'TIME' | 'RISK'
  >('OVERALL');

  const filtered = useMemo(
    () =>
      computedTrades.filter(
        (ct) =>
          ct.trade.trade_date >= dateFilter.startDate &&
          ct.trade.trade_date <= dateFilter.endDate,
      ),
    [computedTrades, dateFilter],
  );

  const totalCapital = riskSettings?.total_trading_capital ?? 500000;
  const metrics = useMemo(
    () => computePerformanceMetrics(filtered, totalCapital),
    [filtered, totalCapital],
  );
  const strategyRows = useMemo(
    () => groupPerformanceByStrategy(filtered, strategies),
    [filtered, strategies],
  );
  const stockRows = useMemo(() => groupPerformanceBySymbol(filtered), [filtered]);
  const styleRows = useMemo(() => groupPerformanceByStyle(filtered), [filtered]);
  const weekdayRows = useMemo(() => groupPnlByPeriod(filtered, 'WEEKDAY', fyStartMonth), [filtered, fyStartMonth]);
  const monthlyRows = useMemo(() => groupPnlByPeriod(filtered, 'MONTHLY', fyStartMonth), [filtered, fyStartMonth]);
  const quarterlyRows = useMemo(() => groupPnlByPeriod(filtered, 'QUARTERLY', fyStartMonth), [filtered, fyStartMonth]);
  const fyRows = useMemo(() => groupPnlByPeriod(filtered, 'FY', fyStartMonth), [filtered, fyStartMonth]);
  const risk = useMemo(
    () => computeRiskUtilization(computedTrades, riskSettings),
    [computedTrades, riskSettings],
  );

  const bestStock = stockRows[0] ?? null;
  const worstStock = stockRows.length > 0 ? stockRows[stockRows.length - 1] : null;

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Trading Analytics</h2>
          <p>
            Consistent performance metrics calculated from logical trades (no partial-exit double
            counting).
          </p>
        </div>
        <div className="page-actions">
          <DateRangeFilter value={dateFilter} onChange={setDateFilter} fyStartMonth={fyStartMonth} />
        </div>
      </div>

      <div className="tabs-bar">
        {(
          [
            ['OVERALL', 'A. Overall Performance'],
            ['STRATEGY', 'B. Strategy Analysis'],
            ['STOCK', 'C. Stock Analysis'],
            ['STYLE', 'D. Trading Style'],
            ['TIME', 'E. Time Analysis'],
            ['RISK', 'F. Risk Analysis'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`tab-btn ${activeTab === key ? 'active' : ''}`}
            onClick={() => setActiveTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab === 'OVERALL' && (
        <div className="kpi-grid-dense">
          <StatCard label="Total Trades" value={String(metrics.totalTrades)} subtext={`${metrics.closedTrades} closed`} />
          <StatCard label="Win Rate" value={formatPct(metrics.winRatePct)} />
          <StatCard
            label="Profit Factor"
            value={metrics.profitFactor === null ? '∞' : String(metrics.profitFactor)}
          />
          <StatCard
            label="Expectancy"
            value={formatINR(metrics.expectancy, true)}
            tone={metrics.expectancy >= 0 ? 'profit' : 'loss'}
          />
          <StatCard
            label="Total Net P&L"
            value={formatINR(metrics.netRealizedPnl, true)}
            tone={metrics.netRealizedPnl >= 0 ? 'profit' : 'loss'}
          />
          <StatCard label="Average P&L" value={formatINR(metrics.averagePnl, true)} />
          <StatCard label="Largest Winner" value={formatINR(metrics.largestWinner, true)} tone="profit" />
          <StatCard label="Largest Loser" value={formatINR(metrics.largestLoser)} tone="loss" />
          <StatCard label="Winning Streak" value={String(metrics.maxWinningStreak)} />
          <StatCard label="Losing Streak" value={String(metrics.maxLosingStreak)} />
          <StatCard
            label="Avg Holding Duration"
            value={metrics.avgHoldingDurationHours !== null ? `${metrics.avgHoldingDurationHours} hrs` : '—'}
          />
          <StatCard
            label="Avg Planned R:R"
            value={metrics.averageRiskReward !== null ? `1 : ${metrics.averageRiskReward}` : '—'}
          />
        </div>
      )}

      {activeTab === 'STRATEGY' && (
        <div>
          <div className="card" style={{ marginBottom: 16 }}>
            <div className="card-header"><h3>Strategy Net P&L</h3></div>
            <div className="card-body"><CategoryBarChart data={strategyRows} /></div>
          </div>
          <BreakdownTable rows={strategyRows} firstCol="Strategy" showRR />
        </div>
      )}

      {activeTab === 'STOCK' && (
        <div>
          <div className="grid-2" style={{ marginBottom: 16 }}>
            <StatCard
              label="Best-Performing Stock"
              value={bestStock ? `${bestStock.label} (${formatINR(bestStock.netPnl, true)})` : '—'}
              tone="profit"
            />
            <StatCard
              label="Worst-Performing Stock"
              value={worstStock ? `${worstStock.label} (${formatINR(worstStock.netPnl, true)})` : '—'}
              tone={worstStock && worstStock.netPnl < 0 ? 'loss' : 'neutral'}
            />
          </div>
          <BreakdownTable rows={stockRows} firstCol="Stock" />
        </div>
      )}

      {activeTab === 'STYLE' && (
        <div>
          <div className="card" style={{ marginBottom: 16 }}>
            <div className="card-header"><h3>Intraday vs Swing vs Positional</h3></div>
            <div className="card-body"><CategoryBarChart data={styleRows} /></div>
          </div>
          <BreakdownTable rows={styleRows} firstCol="Trading Style" />
        </div>
      )}

      {activeTab === 'TIME' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="grid-2">
            <div className="card">
              <div className="card-header"><h3>Weekday Performance</h3></div>
              <div className="card-body"><PnlBarChart data={weekdayRows} /></div>
            </div>
            <div className="card">
              <div className="card-header"><h3>Monthly Performance</h3></div>
              <div className="card-body"><PnlBarChart data={monthlyRows} /></div>
            </div>
            <div className="card">
              <div className="card-header"><h3>Quarterly Performance</h3></div>
              <div className="card-body"><PnlBarChart data={quarterlyRows} /></div>
            </div>
            <div className="card">
              <div className="card-header"><h3>Indian Financial Year Performance</h3></div>
              <div className="card-body"><PnlBarChart data={fyRows} /></div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'RISK' && (
        <div className="kpi-grid-dense">
          <StatCard
            label="Maximum Drawdown"
            value={formatINR(metrics.maxDrawdownAmt)}
            subtext={`${metrics.maxDrawdownPct}% of peak equity`}
            tone="loss"
          />
          <StatCard
            label="Today's Realized Loss"
            value={formatINR(risk.todayRealizedLoss)}
            subtext={`${risk.dailyLossUtilizationPct}% of daily limit`}
          />
          <StatCard
            label="Monthly Realized Loss"
            value={formatINR(risk.monthRealizedLoss)}
            subtext={`${risk.monthlyLossUtilizationPct}% of monthly limit`}
          />
          <StatCard
            label="Capital Utilization"
            value={formatPct(risk.capitalUtilizationPct)}
            subtext={`Open Exposure: ${formatINR(risk.openExposureAmount)}`}
          />
          <StatCard
            label="Planned Open Risk"
            value={formatINR(risk.plannedOpenRisk)}
            subtext={`Total Capital: ${formatINR(risk.totalCapital)}`}
          />
        </div>
      )}
    </div>
  );
}

function BreakdownTable({
  rows,
  firstCol,
  showRR = false,
}: {
  rows: ReturnType<typeof groupPerformanceByStyle>;
  firstCol: string;
  showRR?: boolean;
}) {
  return (
    <div className="card">
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>{firstCol}</th>
              <th className="num">Trades</th>
              <th className="num">Closed</th>
              <th className="num">Wins</th>
              <th className="num">Losses</th>
              <th className="num">Win %</th>
              {showRR && <th className="num">Avg R:R</th>}
              <th className="num">Gross P&L</th>
              <th className="num">Charges</th>
              <th className="num">Net P&L</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={showRR ? 10 : 9} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                  No records available.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.key}>
                  <td><strong>{r.label}</strong></td>
                  <td className="num">{r.trades}</td>
                  <td className="num">{r.closedTrades}</td>
                  <td className="num">{r.wins}</td>
                  <td className="num">{r.losses}</td>
                  <td className="num">{formatPct(r.winRatePct)}</td>
                  {showRR && <td className="num">{r.avgRiskReward ? `1:${r.avgRiskReward}` : '—'}</td>}
                  <td className={`num ${r.grossPnl >= 0 ? 'text-profit' : 'text-loss'}`}>
                    {formatINR(r.grossPnl, true)}
                  </td>
                  <td className="num">{formatINR(r.charges)}</td>
                  <td className={`num ${r.netPnl >= 0 ? 'text-profit' : 'text-loss'}`} style={{ fontWeight: 700 }}>
                    {formatINR(r.netPnl, true)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
