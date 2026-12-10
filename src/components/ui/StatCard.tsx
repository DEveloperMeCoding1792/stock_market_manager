import type { ReactNode } from 'react';

interface StatCardProps {
  label: string;
  value: string;
  subtext?: string;
  tone?: 'neutral' | 'profit' | 'loss' | 'warning';
  icon?: ReactNode;
}

export function StatCard({ label, value, subtext, tone = 'neutral', icon }: StatCardProps) {
  const toneClass =
    tone === 'profit'
      ? 'text-profit'
      : tone === 'loss'
        ? 'text-loss'
        : tone === 'warning'
          ? 'text-warning'
          : '';

  return (
    <div className="stat-card">
      <div className="stat-top">
        <span className="stat-label">{label}</span>
        {icon && <span style={{ color: 'var(--text-muted)' }}>{icon}</span>}
      </div>
      <div className={`stat-value ${toneClass}`}>{value}</div>
      {subtext && <div className="stat-sub">{subtext}</div>}
    </div>
  );
}
