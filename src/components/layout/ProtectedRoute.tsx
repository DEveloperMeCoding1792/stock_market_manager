import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="auth-page">
        <div className="card" style={{ padding: 28, width: 320, textAlign: 'center' }}>
          <div className="skeleton-line" style={{ marginBottom: 12 }} />
          <div className="skeleton-line" style={{ width: '70%', margin: '0 auto' }} />
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}
