import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CategoryBreakdownRow, EquityCurvePoint, PeriodPnlRow } from '../../engine/metrics';
import { formatINR } from '../../lib/formatters';

function CurrencyTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div
      style={{
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border-strong)',
        borderRadius: 6,
        padding: '8px 10px',
        fontSize: '0.78rem',
      }}
    >
      {label && <div style={{ fontWeight: 600, marginBottom: 4 }}>{label}</div>}
      {payload.map((entry, idx) => (
        <div key={idx} className="mono">
          {entry.name}: {formatINR(Number(entry.value ?? 0), true)}
        </div>
      ))}
    </div>
  );
}

export function PnlBarChart({
  data,
  dataKey = 'netPnl',
  nameKey = 'period',
  height = 240,
}: {
  data: PeriodPnlRow[];
  dataKey?: 'netPnl' | 'grossPnl';
  nameKey?: 'period';
  height?: number;
}) {
  if (data.length === 0) {
    return (
      <div style={{ height, display: 'grid', placeItems: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
        No closed trade activity for this period.
      </div>
    );
  }
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
        <XAxis dataKey={nameKey} stroke="var(--chart-axis)" fontSize={11} />
        <YAxis stroke="var(--chart-axis)" fontSize={11} tickFormatter={(v) => `₹${v}`} />
        <Tooltip content={<CurrencyTooltip />} />
        <Bar dataKey={dataKey} name="Net P&L" radius={[4, 4, 0, 0]}>
          {data.map((entry, idx) => (
            <Cell
              key={idx}
              fill={entry[dataKey] >= 0 ? 'var(--profit)' : 'var(--loss)'}
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function EquityCurveChart({
  data,
  height = 250,
}: {
  data: EquityCurvePoint[];
  height?: number;
}) {
  if (data.length === 0) {
    return (
      <div style={{ height, display: 'grid', placeItems: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
        Record closed executions to generate your cumulative equity curve.
      </div>
    );
  }
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
        <XAxis dataKey="date" stroke="var(--chart-axis)" fontSize={11} />
        <YAxis stroke="var(--chart-axis)" fontSize={11} tickFormatter={(v) => `₹${v}`} />
        <Tooltip content={<CurrencyTooltip />} />
        <Area
          type="monotone"
          dataKey="cumulativePnl"
          name="Cumulative Net P&L"
          stroke="var(--accent-primary)"
          fill="var(--accent-soft)"
          strokeWidth={2}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function WinLossPieChart({
  wins,
  losses,
  breakeven = 0,
  height = 230,
}: {
  wins: number;
  losses: number;
  breakeven?: number;
  height?: number;
}) {
  const total = wins + losses + breakeven;
  if (total === 0) {
    return (
      <div style={{ height, display: 'grid', placeItems: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
        No closed trades yet.
      </div>
    );
  }
  const pieData = [
    { name: 'Winning Trades', value: wins, color: 'var(--profit)' },
    { name: 'Losing Trades', value: losses, color: 'var(--loss)' },
    ...(breakeven > 0 ? [{ name: 'Breakeven', value: breakeven, color: 'var(--warning)' }] : []),
  ].filter((d) => d.value > 0);

  return (
    <ResponsiveContainer width="100%" height={height}>
      <PieChart>
        <Pie
          data={pieData}
          dataKey="value"
          nameKey="name"
          cx="50%"
          cy="50%"
          innerRadius={52}
          outerRadius={82}
          paddingAngle={3}
        >
          {pieData.map((entry, idx) => (
            <Cell key={idx} fill={entry.color} />
          ))}
        </Pie>
        <Tooltip />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function CategoryBarChart({
  data,
  height = 240,
}: {
  data: CategoryBreakdownRow[];
  height?: number;
}) {
  if (data.length === 0) {
    return (
      <div style={{ height, display: 'grid', placeItems: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
        No data available for this breakdown.
      </div>
    );
  }
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
        <XAxis dataKey="label" stroke="var(--chart-axis)" fontSize={11} />
        <YAxis stroke="var(--chart-axis)" fontSize={11} tickFormatter={(v) => `₹${v}`} />
        <Tooltip content={<CurrencyTooltip />} />
        <Bar dataKey="netPnl" name="Net P&L" radius={[4, 4, 0, 0]}>
          {data.map((entry, idx) => (
            <Cell key={idx} fill={entry.netPnl >= 0 ? 'var(--profit)' : 'var(--loss)'} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
