import { AlertTriangle, Info, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { StatCard } from '../components/ui/StatCard';
import { computeRiskUtilization } from '../engine/risk';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useTradingData } from '../hooks/useTradingData';
import { formatINR, formatPct } from '../lib/formatters';
import { updateRiskSettings } from '../services/settingsService';

export function RiskManagementPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { computedTrades, riskSettings, refreshAll } = useTradingData();

  const [totalCapital, setTotalCapital] = useState('500000');
  const [maxRiskPct, setMaxRiskPct] = useState('1');
  const [maxRiskAmt, setMaxRiskAmt] = useState('5000');
  const [maxDailyLoss, setMaxDailyLoss] = useState('5000');
  const [maxMonthlyLoss, setMaxMonthlyLoss] = useState('25000');
  const [maxExposurePct, setMaxExposurePct] = useState('80');
  const [preferredRR, setPreferredRR] = useState('2');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!riskSettings) return;
    setTotalCapital(String(riskSettings.total_trading_capital));
    setMaxRiskPct(String(riskSettings.max_risk_per_trade_pct));
    setMaxRiskAmt(
      riskSettings.max_risk_per_trade_amt !== null ? String(riskSettings.max_risk_per_trade_amt) : '',
    );
    setMaxDailyLoss(String(riskSettings.max_daily_loss_amt));
    setMaxMonthlyLoss(String(riskSettings.max_monthly_loss_amt));
    setMaxExposurePct(String(riskSettings.max_open_exposure_pct));
    setPreferredRR(String(riskSettings.preferred_rr_ratio));
  }, [riskSettings]);

  const summary = useMemo(
    () => computeRiskUtilization(computedTrades, riskSettings),
    [computedTrades, riskSettings],
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    setSaving(true);
    try {
      await updateRiskSettings(user.id, {
        total_trading_capital: Number(totalCapital || 0),
        max_risk_per_trade_pct: Number(maxRiskPct || 0),
        max_risk_per_trade_amt: maxRiskAmt !== '' ? Number(maxRiskAmt) : null,
        max_daily_loss_amt: Number(maxDailyLoss || 0),
        max_monthly_loss_amt: Number(maxMonthlyLoss || 0),
        max_open_exposure_pct: Number(maxExposurePct || 0),
        preferred_rr_ratio: Number(preferredRR || 2),
      });
      showToast('Risk limits updated', 'success');
      await refreshAll();
    } catch (err) {
      showToast('Update failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Risk & Capital Utilization</h2>
          <p>
            Configure personal risk thresholds and monitor real-time capital exposure. Warnings are
            informational and never block trade recordkeeping.
          </p>
        </div>
      </div>

      {summary.warnings.length === 0 ? (
        <div className="alert alert-success">
          <ShieldCheck size={17} />
          <span>All current open positions and realized losses are within your configured limits.</span>
        </div>
      ) : (
        summary.warnings.map((w) => (
          <div key={w.code} className={`alert ${w.severity === 'danger' ? 'alert-danger' : 'alert-warning'}`}>
            <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{w.message}</span>
          </div>
        ))
      )}

      <div className="kpi-grid-dense">
        <StatCard label="Trading Capital" value={formatINR(summary.totalCapital)} />
        <StatCard
          label="Open Exposure"
          value={formatINR(summary.openExposureAmount)}
          subtext={`Capital Utilization: ${formatPct(summary.capitalUtilizationPct)}`}
        />
        <StatCard
          label="Planned Open Risk"
          value={formatINR(summary.plannedOpenRisk)}
          subtext={`Max/trade limit: ${formatINR(summary.maxRiskPerTradeLimit)}`}
        />
        <StatCard
          label="Daily Loss Used"
          value={formatINR(summary.todayRealizedLoss)}
          tone={summary.dailyLossUtilizationPct >= 100 ? 'loss' : 'neutral'}
          subtext={`${formatPct(summary.dailyLossUtilizationPct)} of daily limit`}
        />
        <StatCard
          label="Monthly Loss Used"
          value={formatINR(summary.monthRealizedLoss)}
          tone={summary.monthlyLossUtilizationPct >= 100 ? 'loss' : 'neutral'}
          subtext={`${formatPct(summary.monthlyLossUtilizationPct)} of monthly limit`}
        />
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h3>Risk Threshold Configuration</h3>
            <div className="card-subtitle">Personal capital & drawdown rules</div>
          </div>
        </div>
        <div className="card-body">
          <form onSubmit={(e) => void handleSave(e)} className="form-grid-3">
            <div className="field">
              <label>Total Trading Capital (₹)</label>
              <input
                type="number"
                step="100"
                min="0"
                className="input"
                value={totalCapital}
                onChange={(e) => setTotalCapital(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Max Risk Per Trade (%)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                className="input"
                value={maxRiskPct}
                onChange={(e) => setMaxRiskPct(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Max Risk Per Trade (₹ Override)</label>
              <input
                type="number"
                step="100"
                min="0"
                className="input"
                placeholder="Optional fixed ₹ cap"
                value={maxRiskAmt}
                onChange={(e) => setMaxRiskAmt(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Max Daily Loss Limit (₹)</label>
              <input
                type="number"
                step="100"
                min="0"
                className="input"
                value={maxDailyLoss}
                onChange={(e) => setMaxDailyLoss(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Max Monthly Loss Limit (₹)</label>
              <input
                type="number"
                step="100"
                min="0"
                className="input"
                value={maxMonthlyLoss}
                onChange={(e) => setMaxMonthlyLoss(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Max Open Exposure (%)</label>
              <input
                type="number"
                step="1"
                min="0"
                max="100"
                className="input"
                value={maxExposurePct}
                onChange={(e) => setMaxExposurePct(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Preferred Risk/Reward Ratio (1 : X)</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                className="input"
                value={preferredRR}
                onChange={(e) => setPreferredRR(e.target.value)}
              />
            </div>
            <div className="full-span" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Info size={14} /> Recordkeeping analytics only — not investment advice or order execution.
              </span>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving...' : 'Save Risk Settings'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
