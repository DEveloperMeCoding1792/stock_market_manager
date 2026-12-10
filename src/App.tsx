import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/layout/AppLayout';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { AuthProvider } from './hooks/useAuth';
import { ThemeProvider } from './hooks/useTheme';
import { ToastProvider } from './hooks/useToast';
import { TradingDataProvider } from './hooks/useTradingData';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { LoginPage } from './pages/auth/LoginPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { BrokerStatementsPage } from './pages/BrokerStatementsPage';
import { DashboardPage } from './pages/DashboardPage';
import { PositionsPage } from './pages/PositionsPage';
import { PsychologyPage } from './pages/PsychologyPage';
import { ReportsPage } from './pages/ReportsPage';
import { RiskManagementPage } from './pages/RiskManagementPage';
import { SettingsPage } from './pages/SettingsPage';
import { TradeCalendarPage } from './pages/TradeCalendarPage';
import { TradeDetailsPage } from './pages/TradeDetailsPage';
import { TradingJournalPage } from './pages/TradingJournalPage';
import { WatchlistPage } from './pages/WatchlistPage';

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route
                path="/*"
                element={
                  <ProtectedRoute>
                    <TradingDataProvider>
                      <AppLayout>
                        <Routes>
                          <Route path="/" element={<DashboardPage />} />
                          <Route path="/journal" element={<TradingJournalPage />} />
                          <Route path="/journal/:id" element={<TradeDetailsPage />} />
                          <Route path="/calendar" element={<TradeCalendarPage />} />
                          <Route path="/positions" element={<PositionsPage />} />
                          <Route path="/analytics" element={<AnalyticsPage />} />
                          <Route path="/psychology" element={<PsychologyPage />} />
                          <Route path="/watchlist" element={<WatchlistPage />} />
                          <Route path="/statements" element={<BrokerStatementsPage />} />
                          <Route path="/reports" element={<ReportsPage />} />
                          <Route path="/risk" element={<RiskManagementPage />} />
                          <Route path="/settings" element={<SettingsPage />} />
                          <Route path="*" element={<Navigate to="/" replace />} />
                        </Routes>
                      </AppLayout>
                    </TradingDataProvider>
                  </ProtectedRoute>
                }
              />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default App;
