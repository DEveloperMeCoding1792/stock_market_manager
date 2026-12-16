import {
  BarChart3,
  BookOpen,
  Brain,
  Briefcase,
  CalendarDays,
  Eye,
  FileDown,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  Settings,
  ShieldAlert,
  Smartphone,
  Sun,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { SIDEBAR_NAV_ITEMS, type NavItem } from '../../constants/navigation';
import { useAuth } from '../../hooks/useAuth';
import { usePwaInstall } from '../../hooks/usePwaInstall';
import { useTheme } from '../../hooks/useTheme';
import { useTradingData } from '../../hooks/useTradingData';

function renderNavIcon(name: NavItem['iconName']) {
  const props = { size: 17 };
  switch (name) {
    case 'LayoutDashboard':
      return <LayoutDashboard {...props} />;
    case 'BookOpen':
      return <BookOpen {...props} />;
    case 'CalendarDays':
      return <CalendarDays {...props} />;
    case 'Briefcase':
      return <Briefcase {...props} />;
    case 'BarChart3':
      return <BarChart3 {...props} />;
    case 'Brain':
      return <Brain {...props} />;
    case 'Eye':
      return <Eye {...props} />;
    case 'FileSpreadsheet':
      return <FileSpreadsheet {...props} />;
    case 'FileDown':
      return <FileDown {...props} />;
    case 'ShieldAlert':
      return <ShieldAlert {...props} />;
    case 'Settings':
      return <Settings {...props} />;
  }
}

export function AppLayout({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { canInstall, promptInstall } = usePwaInstall();
  const { refreshAll, loading, profile } = useTradingData();
  const location = useLocation();

  const currentNav =
    SIDEBAR_NAV_ITEMS.find((item) =>
      item.path === '/' ? location.pathname === '/' : location.pathname.startsWith(item.path),
    ) ?? SIDEBAR_NAV_ITEMS[0];

  return (
    <div className="app-shell">
      {mobileOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`sidebar ${mobileOpen ? 'is-open' : ''}`} aria-label="Main navigation">
        <div className="sidebar-brand">
          <div className="brand-title">
            <span className="brand-mark">EL</span>
            <div>
              <div>EquityLedger</div>
              <div className="brand-sub">NSE · BSE Equity</div>
            </div>
          </div>
          <button
            type="button"
            className="btn-icon mobile-menu-btn"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <X size={16} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {SIDEBAR_NAV_ITEMS.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) => `nav-link-item ${isActive ? 'active' : ''}`}
              onClick={() => setMobileOpen(false)}
            >
              {renderNavIcon(item.iconName)}
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
            {profile?.full_name || user?.email || 'Owner Account'}
          </div>
          <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {user?.email}
          </div>
          <div>Private Single-Owner Ledger</div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="btn-icon mobile-menu-btn"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={18} />
            </button>
            <h1 className="topbar-page-title">{currentNav.label}</h1>
          </div>

          <div className="topbar-right">
            <span className="market-pill">INR · IST (UTC+5:30)</span>
            {canInstall && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => void promptInstall()}
                title="Install EquityLedger as an app"
              >
                <Smartphone size={14} />
                <span>Install App</span>
              </button>
            )}
            <button
              type="button"
              className="btn-icon"
              onClick={() => void refreshAll()}
              disabled={loading}
              title="Refresh data"
              aria-label="Refresh data"
            >
              <RefreshCw size={16} className={loading ? 'spin' : ''} />
            </button>
            <button
              type="button"
              className="btn-icon"
              onClick={toggleTheme}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              aria-label="Toggle color theme"
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void logout()}
            >
              <LogOut size={14} />
              <span>Logout</span>
            </button>
          </div>
        </header>

        <main className="page-content">{children}</main>
      </div>
    </div>
  );
}
