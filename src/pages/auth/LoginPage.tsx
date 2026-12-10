import { Lock, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { sendPasswordResetEmail, signInWithEmail } from '../../services/authService';

export function LoginPage() {
  const { user, loading, configured } = useAuth();
  const { showToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'LOGIN' | 'FORGOT'>('LOGIN');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  if (!loading && user) {
    return <Navigate to="/" replace />;
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      await signInWithEmail(email.trim(), password);
      showToast('Signed in', 'success', 'Welcome back to EquityLedger.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      await sendPasswordResetEmail(email.trim());
      setInfoMsg('Password recovery instructions have been sent to your registered email.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not send reset email.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 9,
              background: 'var(--accent-primary)',
              color: '#fff',
              display: 'grid',
              placeItems: 'center',
              fontWeight: 700,
            }}
          >
            <Lock size={18} />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700 }}>EquityLedger India</h1>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              Personal Indian Equity Trading Journal (NSE · BSE)
            </div>
          </div>
        </div>

        {!configured && (
          <div className="alert alert-warning">
            Supabase environment variables are not configured yet. Set{' '}
            <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> in your{' '}
            <code>.env</code> or Vercel environment settings.
          </div>
        )}

        {errorMsg && <div className="alert alert-danger">{errorMsg}</div>}
        {infoMsg && <div className="alert alert-success">{infoMsg}</div>}

        {mode === 'LOGIN' ? (
          <form onSubmit={(e) => void handleLogin(e)} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="field">
              <label htmlFor="login-email">Owner Email</label>
              <input
                id="login-email"
                type="email"
                className="input"
                autoComplete="email"
                required
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="login-password">Password</label>
              <input
                id="login-password"
                type="password"
                className="input"
                autoComplete="current-password"
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', padding: '10px 14px' }}
              disabled={submitting || !configured}
            >
              {submitting ? 'Signing in...' : 'Sign In to Private Journal'}
            </button>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setMode('FORGOT');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
              >
                Forgot password?
              </button>
              <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <ShieldCheck size={13} /> Private Single-Owner Access
              </span>
            </div>
          </form>
        ) : (
          <form
            onSubmit={(e) => void handleResetRequest(e)}
            style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
          >
            <div className="field">
              <label htmlFor="reset-email">Registered Owner Email</label>
              <input
                id="reset-email"
                type="email"
                className="input"
                required
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={submitting || !configured}>
              {submitting ? 'Sending...' : 'Send Recovery Link'}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setMode('LOGIN');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
            >
              Back to Sign In
            </button>
          </form>
        )}

        <div
          style={{
            marginTop: 18,
            paddingTop: 14,
            borderTop: '1px solid var(--border-subtle)',
            fontSize: '0.75rem',
            color: 'var(--text-muted)',
          }}
        >
          Public signup is disabled. Owner accounts are provisioned directly via Supabase Auth
          with database-level Row Level Security.
        </div>
      </div>
    </div>
  );
}
