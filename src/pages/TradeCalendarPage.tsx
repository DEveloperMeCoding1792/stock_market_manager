import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Modal } from '../components/ui/Modal';
import { StatCard } from '../components/ui/StatCard';
import type { ComputedTrade } from '../engine/executions';
import { useTradingData } from '../hooks/useTradingData';
import { formatDateIST, formatINR, formatINRCompact, toISTDateKey } from '../lib/formatters';

interface DaySummary {
  dateKey: string;
  netPnl: number;
  closedCount: number;
  wins: number;
  losses: number;
  trades: ComputedTrade[];
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function TradeCalendarPage() {
  const { computedTrades } = useTradingData();

  const todayIST = toISTDateKey();
  const [year, setYear] = useState(() => Number(todayIST.slice(0, 4)));
  const [month, setMonth] = useState(() => Number(todayIST.slice(5, 7))); // 1..12
  const [selectedDay, setSelectedDay] = useState<DaySummary | null>(null);

  const dayMap = useMemo(() => {
    const map = new Map<string, DaySummary>();
    for (const ct of computedTrades) {
      if (ct.derivedStatus !== 'CLOSED' && ct.totalExitQty === 0) continue;
      const dateKey = ct.lastExitAt ? toISTDateKey(ct.lastExitAt) : ct.trade.trade_date;
      const existing = map.get(dateKey) ?? {
        dateKey,
        netPnl: 0,
        closedCount: 0,
        wins: 0,
        losses: 0,
        trades: [],
      };
      existing.netPnl += ct.netRealizedPnl;
      if (ct.derivedStatus === 'CLOSED') {
        existing.closedCount += 1;
        if (ct.netRealizedPnl > 0) existing.wins += 1;
        else if (ct.netRealizedPnl < 0) existing.losses += 1;
      }
      existing.trades.push(ct);
      map.set(dateKey, existing);
    }
    return map;
  }, [computedTrades]);

  const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const firstWeekday = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7; // Mon=0..Sun=6

  const monthSummaries = Array.from(dayMap.values()).filter((d) =>
    d.dateKey.startsWith(monthPrefix),
  );
  const monthlyNetPnl = monthSummaries.reduce((s, d) => s + d.netPnl, 0);
  const greenDays = monthSummaries.filter((d) => d.netPnl > 0).length;
  const redDays = monthSummaries.filter((d) => d.netPnl < 0).length;

  const monthLabel = new Intl.DateTimeFormat('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 1)));

  const goPrevMonth = () => {
    if (month === 1) {
      setMonth(12);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (month === 12) {
      setMonth(1);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Trade Calendar</h2>
          <p>Daily realized P&L, closed trade counts, and win/loss distribution.</p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={goPrevMonth}>
            <ChevronLeft size={15} /> Prev
          </button>
          <span className="mono" style={{ fontWeight: 700, minWidth: 145, textAlign: 'center' }}>
            {monthLabel}
          </span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={goNextMonth}>
            Next <ChevronRight size={15} />
          </button>
        </div>
      </div>

      <div className="kpi-grid" style={{ marginBottom: 18 }}>
        <StatCard
          label="Monthly Net P&L"
          value={formatINR(monthlyNetPnl, true)}
          tone={monthlyNetPnl >= 0 ? 'profit' : 'loss'}
        />
        <StatCard label="Trading Days" value={String(monthSummaries.length)} />
        <StatCard label="Green Days" value={String(greenDays)} tone="profit" />
        <StatCard label="Red Days" value={String(redDays)} tone="loss" />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="calendar-grid">
            {WEEKDAYS.map((w) => (
              <div key={w} className="calendar-weekday">
                {w}
              </div>
            ))}

            {Array.from({ length: firstWeekday }).map((_, i) => (
              <div key={`blank-${i}`} className="calendar-day is-empty" />
            ))}

            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const dayNum = idx + 1;
              const dateKey = `${monthPrefix}-${String(dayNum).padStart(2, '0')}`;
              const info = dayMap.get(dateKey);
              const toneClass = !info
                ? ''
                : info.netPnl > 0
                  ? 'is-profit'
                  : info.netPnl < 0
                    ? 'is-loss'
                    : '';

              return (
                <button
                  key={dateKey}
                  type="button"
                  className={`calendar-day ${toneClass}`}
                  onClick={() =>
                    setSelectedDay(
                      info ?? {
                        dateKey,
                        netPnl: 0,
                        closedCount: 0,
                        wins: 0,
                        losses: 0,
                        trades: [],
                      },
                    )
                  }
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                    <span className="mono" style={{ fontSize: '0.76rem', fontWeight: 700 }}>
                      {dayNum}
                    </span>
                    {info && (
                      <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                        {info.closedCount}T ({info.wins}W/{info.losses}L)
                      </span>
                    )}
                  </div>
                  {info ? (
                    <div
                      className={`mono ${info.netPnl >= 0 ? 'text-profit' : 'text-loss'}`}
                      style={{ fontSize: '0.82rem', fontWeight: 700 }}
                    >
                      {formatINRCompact(info.netPnl)}
                    </div>
                  ) : (
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>—</div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <Modal
        open={Boolean(selectedDay)}
        onClose={() => setSelectedDay(null)}
        title={`Daily Trading Details — ${selectedDay ? formatDateIST(selectedDay.dateKey) : ''}`}
      >
        {selectedDay && (
          <div>
            <div className="kpi-grid-dense" style={{ marginBottom: 14 }}>
              <StatCard
                label="Day Net P&L"
                value={formatINR(selectedDay.netPnl, true)}
                tone={selectedDay.netPnl >= 0 ? 'profit' : 'loss'}
              />
              <StatCard label="Closed Trades" value={String(selectedDay.closedCount)} />
              <StatCard
                label="Win / Loss"
                value={`${selectedDay.wins}W / ${selectedDay.losses}L`}
              />
            </div>

            {selectedDay.trades.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.86rem' }}>
                No closed or partial exit activity recorded on this date.
              </div>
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
                    {selectedDay.trades.map((ct) => (
                      <tr key={ct.trade.id}>
                        <td className="mono">
                          <Link to={`/journal/${ct.trade.id}`}>{ct.trade.trade_code}</Link>
                        </td>
                        <td>
                          <strong>{ct.trade.symbol}</strong> ({ct.trade.exchange})
                        </td>
                        <td>{ct.trade.trading_style}</td>
                        <td className={`num ${ct.netRealizedPnl >= 0 ? 'text-profit' : 'text-loss'}`}>
                          {formatINR(ct.netRealizedPnl, true)}
                        </td>
                        <td>{ct.derivedStatus}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
