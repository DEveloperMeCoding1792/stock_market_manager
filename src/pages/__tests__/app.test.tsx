import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { SIDEBAR_NAV_ITEMS } from '../../constants/navigation';
import { AuthProvider } from '../../hooks/useAuth';
import { ThemeProvider } from '../../hooks/useTheme';
import { ToastProvider } from '../../hooks/useToast';
import { LoginPage } from '../auth/LoginPage';

describe('Authentication & Navigation Integrity', () => {
  it('renders single-owner login page with no public signup option', () => {
    render(
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <MemoryRouter>
              <LoginPage />
            </MemoryRouter>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>,
    );

    expect(screen.getByText(/EquityLedger India/i)).toBeInTheDocument();
    expect(screen.getByText(/Public signup is disabled/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /sign up|register|create account/i })).not.toBeInTheDocument();
  });

  it('defines all 11 required sidebar navigation modules', () => {
    const labels = SIDEBAR_NAV_ITEMS.map((i) => i.label);
    expect(labels).toEqual([
      'Dashboard',
      'Trading Journal',
      'Trade Calendar',
      'Positions',
      'Trading Analytics',
      'Trading Psychology',
      'Watchlist',
      'Broker Statements',
      'Reports',
      'Risk Management',
      'Settings',
    ]);
  });
});
