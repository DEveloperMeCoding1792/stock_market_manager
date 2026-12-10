export function DashboardSkeleton() {
  return (
    <div>
      <div className="kpi-grid">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="stat-card">
            <div className="skeleton-line" style={{ width: '55%' }} />
            <div className="skeleton-line" style={{ width: '75%', height: 24, marginTop: 4 }} />
            <div className="skeleton-line" style={{ width: '40%' }} />
          </div>
        ))}
      </div>
      <div className="grid-2">
        <div className="card">
          <div className="card-body">
            <div className="skeleton-line" style={{ height: 240 }} />
          </div>
        </div>
        <div className="card">
          <div className="card-body">
            <div className="skeleton-line" style={{ height: 240 }} />
          </div>
        </div>
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="card">
      <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="skeleton-line" style={{ height: 32 }} />
        ))}
      </div>
    </div>
  );
}
