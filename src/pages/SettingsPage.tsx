import { Database, Download, Edit2, Plus, Smartphone, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Modal } from '../components/ui/Modal';
import { DEFAULT_INDIA_CHARGE_RATES, EXCHANGES, TRADING_STYLES } from '../constants/market';
import { useAuth } from '../hooks/useAuth';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { useTheme } from '../hooks/useTheme';
import { useToast } from '../hooks/useToast';
import { useTradingData } from '../hooks/useTradingData';
import {
  downloadFullJsonBackup,
  restoreBackupForOwner,
  validateBackupFileText,
  type JournalBackupPayload,
} from '../services/backupService';
import { buildReportData, exportReportFile } from '../services/reportExportService';
import {
  createDefaultZerodhaLikeBroker,
  deleteBroker,
  deleteStrategy,
  updateProfile,
  updateUserSettings,
  upsertBroker,
  upsertStrategy,
} from '../services/settingsService';
import type {
  Broker,
  BrokerageType,
  Exchange,
  TradingStrategy,
  TradingStyle,
} from '../types/domain';

export function SettingsPage() {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const { canInstall, isStandalone, promptInstall } = usePwaInstall();
  const { showToast } = useToast();
  const {
    profile,
    userSettings,
    riskSettings,
    brokers,
    strategies,
    trades,
    transactions,
    stockPrices,
    journalEntries,
    watchlists,
    watchlistItems,
    documents,
    documentMappings,
    computedTrades,
    refreshAll,
  } = useTradingData();

  const [tab, setTab] = useState<'GENERAL' | 'BROKERS' | 'STRATEGIES' | 'DATA'>('GENERAL');

  // General profile & preferences
  const [fullName, setFullName] = useState('');
  const [defaultExch, setDefaultExch] = useState<Exchange>('NSE');
  const [defaultStyle, setDefaultStyle] = useState<TradingStyle>('SWING');
  const [fyStartMonth, setFyStartMonth] = useState('4');
  const [savingGeneral, setSavingGeneral] = useState(false);

  // Broker modal
  const [brokerModal, setBrokerModal] = useState(false);
  const [editingBroker, setEditingBroker] = useState<Broker | null>(null);
  const [bName, setBName] = useState('');
  const [bCode, setBCode] = useState('');
  const [bType, setBType] = useState<BrokerageType>('FLAT');
  const [bVal, setBVal] = useState('20');
  const [bMax, setBMax] = useState('20');
  const [bSttIntra, setBSttIntra] = useState('0.025');
  const [bSttDel, setBSttDel] = useState('0.1');
  const [bNse, setBNse] = useState('0.00297');
  const [bBse, setBBse] = useState('0.00375');
  const [bSebi, setBSebi] = useState('0.0001');
  const [bGst, setBGst] = useState('18');
  const [bStampDel, setBStampDel] = useState('0.015');
  const [bStampIntra, setBStampIntra] = useState('0.003');
  const [bDp, setBDp] = useState('0');
  const [bEffDate, setBEffDate] = useState('2024-10-01');
  const [bDefault, setBDefault] = useState(false);

  // Strategy modal
  const [stratModal, setStratModal] = useState(false);
  const [editingStrat, setEditingStrat] = useState<TradingStrategy | null>(null);
  const [sName, setSName] = useState('');
  const [sDesc, setSDesc] = useState('');
  const [sStyle, setSStyle] = useState<string>('');
  const [sRR, setSRR] = useState('');
  const [sActive, setSActive] = useState(true);

  // Backup restore
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingRestore, setPendingRestore] = useState<JournalBackupPayload | null>(null);
  const [restoreMode, setRestoreMode] = useState<'MERGE_SKIP_EXISTING' | 'OVERWRITE_MATCHING'>(
    'MERGE_SKIP_EXISTING',
  );
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    if (profile) setFullName(profile.full_name);
    if (userSettings) {
      setDefaultExch(userSettings.default_exchange);
      setDefaultStyle(userSettings.default_trading_style);
      setFyStartMonth(String(userSettings.fy_start_month));
    }
  }, [profile, userSettings]);

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    setSavingGeneral(true);
    try {
      await Promise.all([
        updateProfile(user.id, {
          full_name: fullName.trim() || 'Trader',
          timezone: 'Asia/Kolkata',
          default_currency: 'INR',
        }),
        updateUserSettings(user.id, {
          default_exchange: defaultExch,
          default_trading_style: defaultStyle,
          fy_start_month: Number(fyStartMonth || 4),
          theme,
        }),
      ]);
      showToast('Settings saved', 'success');
      await refreshAll();
    } catch (err) {
      showToast('Save failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingGeneral(false);
    }
  };

  const openBrokerForm = (b?: Broker) => {
    if (b) {
      setEditingBroker(b);
      setBName(b.name);
      setBCode(b.code);
      setBType(b.brokerage_type);
      setBVal(String(b.brokerage_value));
      setBMax(b.brokerage_max !== null ? String(b.brokerage_max) : '');
      setBSttIntra(String(b.stt_intraday_sell_pct));
      setBSttDel(String(b.stt_delivery_pct));
      setBNse(String(b.exchange_txn_nse_pct));
      setBBse(String(b.exchange_txn_bse_pct));
      setBSebi(String(b.sebi_charges_pct));
      setBGst(String(b.gst_pct));
      setBStampDel(String(b.stamp_duty_delivery_pct));
      setBStampIntra(String(b.stamp_duty_intraday_pct));
      setBDp(String(b.dp_charge_per_sell));
      setBEffDate(b.charge_rates_effective_from ?? '2024-10-01');
      setBDefault(b.is_default);
    } else {
      setEditingBroker(null);
      setBName('');
      setBCode('');
      setBType('FLAT');
      setBVal(String(DEFAULT_INDIA_CHARGE_RATES.brokerage_value));
      setBMax(String(DEFAULT_INDIA_CHARGE_RATES.brokerage_max));
      setBSttIntra(String(DEFAULT_INDIA_CHARGE_RATES.stt_intraday_sell_pct));
      setBSttDel(String(DEFAULT_INDIA_CHARGE_RATES.stt_delivery_pct));
      setBNse(String(DEFAULT_INDIA_CHARGE_RATES.exchange_txn_nse_pct));
      setBBse(String(DEFAULT_INDIA_CHARGE_RATES.exchange_txn_bse_pct));
      setBSebi(String(DEFAULT_INDIA_CHARGE_RATES.sebi_charges_pct));
      setBGst(String(DEFAULT_INDIA_CHARGE_RATES.gst_pct));
      setBStampDel(String(DEFAULT_INDIA_CHARGE_RATES.stamp_duty_delivery_pct));
      setBStampIntra(String(DEFAULT_INDIA_CHARGE_RATES.stamp_duty_intraday_pct));
      setBDp('0');
      setBEffDate(DEFAULT_INDIA_CHARGE_RATES.effectiveFrom);
      setBDefault(brokers.length === 0);
    }
    setBrokerModal(true);
  };

  const handleSaveBroker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    try {
      await upsertBroker(
        user.id,
        {
          name: bName.trim(),
          code: bCode.trim().toUpperCase(),
          brokerage_type: bType,
          brokerage_value: Number(bVal || 0),
          brokerage_max: bMax !== '' ? Number(bMax) : null,
          stt_intraday_sell_pct: Number(bSttIntra || 0),
          stt_delivery_pct: Number(bSttDel || 0),
          exchange_txn_nse_pct: Number(bNse || 0),
          exchange_txn_bse_pct: Number(bBse || 0),
          sebi_charges_pct: Number(bSebi || 0),
          gst_pct: Number(bGst || 18),
          stamp_duty_delivery_pct: Number(bStampDel || 0),
          stamp_duty_intraday_pct: Number(bStampIntra || 0),
          dp_charge_per_sell: Number(bDp || 0),
          charge_rates_effective_from: bEffDate || null,
          notes: null,
          is_default: bDefault,
        },
        editingBroker?.id,
      );
      setBrokerModal(false);
      showToast('Broker profile saved', 'success');
      await refreshAll();
    } catch (err) {
      showToast('Save failed', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const openStrategyForm = (s?: TradingStrategy) => {
    if (s) {
      setEditingStrat(s);
      setSName(s.name);
      setSDesc(s.description ?? '');
      setSStyle(s.default_style ?? '');
      setSRR(s.target_rr !== null ? String(s.target_rr) : '');
      setSActive(s.is_active);
    } else {
      setEditingStrat(null);
      setSName('');
      setSDesc('');
      setSStyle('SWING');
      setSRR('2.0');
      setSActive(true);
    }
    setStratModal(true);
  };

  const handleSaveStrategy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    try {
      await upsertStrategy(
        user.id,
        {
          name: sName.trim(),
          description: sDesc.trim() || null,
          default_style: (sStyle || null) as TradingStyle | null,
          target_rr: sRR !== '' ? Number(sRR) : null,
          is_active: sActive,
        },
        editingStrat?.id,
      );
      setStratModal(false);
      showToast('Strategy saved', 'success');
      await refreshAll();
    } catch (err) {
      showToast('Save failed', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const handleDownloadBackup = () => {
    downloadFullJsonBackup({
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      currency: 'INR',
      data: {
        brokers,
        strategies,
        trades,
        trade_transactions: transactions,
        stock_prices: stockPrices,
        daily_journal: journalEntries,
        watchlists,
        watchlist_items: watchlistItems,
        risk_settings: riskSettings,
        user_settings: userSettings,
        trade_documents_metadata: documents,
        document_trade_mappings: documentMappings,
      },
    });
    showToast('Full JSON backup downloaded', 'success');
  };

  const handleSelectRestoreFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const validated = validateBackupFileText(text);
      setPendingRestore(validated);
    } catch (err) {
      showToast('Invalid backup file', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Settings & Configuration</h2>
          <p>Profile, Indian market defaults, broker charge profiles, strategies, and backups.</p>
        </div>
      </div>

      <div className="tabs-bar">
        {(
          [
            ['GENERAL', 'Profile, Market & Display'],
            ['BROKERS', 'Brokers & Charges'],
            ['STRATEGIES', 'Trading Strategies'],
            ['DATA', 'Backup & Data Recovery'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`tab-btn ${tab === key ? 'active' : ''}`}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'GENERAL' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card">
            <div className="card-header"><h3>Owner Profile & Market Preferences</h3></div>
            <div className="card-body">
              <form onSubmit={(e) => void handleSaveGeneral(e)} className="form-grid">
                <div className="field">
                  <label>Full Name</label>
                  <input type="text" className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} />
                </div>
                <div className="field">
                  <label>Owner Email (Auth)</label>
                  <input type="email" className="input" disabled value={user?.email ?? ''} />
                </div>
                <div className="field">
                  <label>Timezone</label>
                  <input type="text" className="input" disabled value="Asia/Kolkata (IST UTC+5:30)" />
                </div>
                <div className="field">
                  <label>Default Currency</label>
                  <input type="text" className="input" disabled value="INR (₹ Indian Rupee · en-IN)" />
                </div>
                <div className="field">
                  <label>Default Exchange</label>
                  <select className="select" value={defaultExch} onChange={(e) => setDefaultExch(e.target.value as Exchange)}>
                    {EXCHANGES.map((ex) => (
                      <option key={ex.value} value={ex.value}>{ex.label}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Default Trading Style</label>
                  <select className="select" value={defaultStyle} onChange={(e) => setDefaultStyle(e.target.value as TradingStyle)}>
                    {TRADING_STYLES.map((st) => (
                      <option key={st.value} value={st.value}>{st.label}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Financial Year Start Month</label>
                  <select className="select" value={fyStartMonth} onChange={(e) => setFyStartMonth(e.target.value)}>
                    <option value="4">April (Indian FY: Apr – Mar)</option>
                    <option value="1">January (Calendar Year)</option>
                  </select>
                </div>
                <div className="field">
                  <label>Color Theme</label>
                  <select className="select" value={theme} onChange={(e) => setTheme(e.target.value as 'dark' | 'light')}>
                    <option value="dark">Dark Navy (Fintech)</option>
                    <option value="light">Light Institutional</option>
                  </select>
                </div>
                <div className="full-span" style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="submit" className="btn btn-primary" disabled={savingGeneral}>
                    {savingGeneral ? 'Saving...' : 'Save Preferences'}
                  </button>
                </div>
              </form>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <h3>Install as Mobile / Desktop App (₹0 PWA)</h3>
                <div className="card-subtitle">
                  Install EquityLedger directly onto your phone home screen without Play Store fees
                </div>
              </div>
              {canInstall && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => void promptInstall()}
                >
                  <Smartphone size={14} /> Install App Now
                </button>
              )}
            </div>
            <div className="card-body" style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', display: 'grid', gap: 6 }}>
              {isStandalone ? (
                <div className="alert alert-success" style={{ marginBottom: 0 }}>
                  Running in installed standalone app mode.
                </div>
              ) : (
                <>
                  <div>
                    <strong>Android (Chrome):</strong> Open this site in Chrome, tap the{' '}
                    <strong>⋮ menu</strong> (top-right) and choose <strong>Add to Home screen</strong>{' '}
                    or <strong>Install app</strong>.
                  </div>
                  <div>
                    <strong>iPhone / iPad (Safari):</strong> Tap the <strong>Share</strong> icon and
                    choose <strong>Add to Home Screen</strong>.
                  </div>
                  <div>
                    <strong>Windows / Mac (Chrome / Edge):</strong> Click the <strong>Install</strong>{' '}
                    icon in the browser address bar or use the <strong>Install App</strong> button in
                    the top bar.
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'BROKERS' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
            <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              Configure broker-specific brokerage and statutory charges (effective Oct 2024 defaults).
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={async () => {
                  if (!user?.id) return;
                  try {
                    await createDefaultZerodhaLikeBroker(user.id, 'Zerodha Equity', 'ZERODHA');
                    showToast('Added Zerodha standard profile', 'success');
                    await refreshAll();
                  } catch (err) {
                    showToast('Failed to add broker', 'error', err instanceof Error ? err.message : undefined);
                  }
                }}
              >
                + Add Standard Indian Discount Broker
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => openBrokerForm()}>
                <Plus size={14} /> Add Custom Broker
              </button>
            </div>
          </div>

          <div className="card" style={{ marginBottom: 16 }}>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Broker</th>
                    <th>Brokerage</th>
                    <th className="num">STT (Intra/Del)</th>
                    <th className="num">Exch (NSE/BSE)</th>
                    <th className="num">GST</th>
                    <th>Effective</th>
                    <th>Default</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {brokers.length === 0 ? (
                    <tr>
                      <td colSpan={8} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                        No brokers configured. Using default Indian equity rates until you add one.
                      </td>
                    </tr>
                  ) : (
                    brokers.map((b) => (
                      <tr key={b.id}>
                        <td><strong>{b.name}</strong> ({b.code})</td>
                        <td>{b.brokerage_type} · ₹{b.brokerage_value}</td>
                        <td className="num">{b.stt_intraday_sell_pct}% / {b.stt_delivery_pct}%</td>
                        <td className="num">{b.exchange_txn_nse_pct}% / {b.exchange_txn_bse_pct}%</td>
                        <td className="num">{b.gst_pct}%</td>
                        <td>{b.charge_rates_effective_from || '—'}</td>
                        <td>{b.is_default ? <span className="badge badge-profit">Default</span> : '—'}</td>
                        <td>
                          <div style={{ display: 'flex', gap: 5 }}>
                            <button type="button" className="btn-icon" onClick={() => openBrokerForm(b)}><Edit2 size={13} /></button>
                            <button
                              type="button"
                              className="btn-icon"
                              onClick={async () => {
                                if (!user?.id) return;
                                await deleteBroker(user.id, b.id);
                                showToast('Broker deleted', 'success');
                                await refreshAll();
                              }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <div className="card-header"><h3>Documented Charge Calculation Assumptions</h3></div>
            <div className="card-body">
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.82rem', color: 'var(--text-secondary)', display: 'grid', gap: 4 }}>
                {DEFAULT_INDIA_CHARGE_RATES.assumptions.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {tab === 'STRATEGIES' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 14 }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => openStrategyForm()}>
              <Plus size={14} /> Add Strategy
            </button>
          </div>
          <div className="card">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Strategy Name</th>
                    <th>Default Style</th>
                    <th className="num">Target R:R</th>
                    <th>Status</th>
                    <th>Description</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {strategies.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                        No strategies created yet.
                      </td>
                    </tr>
                  ) : (
                    strategies.map((s) => (
                      <tr key={s.id}>
                        <td><strong>{s.name}</strong></td>
                        <td>{s.default_style ?? 'Any'}</td>
                        <td className="num">{s.target_rr ? `1:${s.target_rr}` : '—'}</td>
                        <td>
                          <span className={`badge ${s.is_active ? 'badge-profit' : 'badge-neutral'}`}>
                            {s.is_active ? 'Active' : 'Archived'}
                          </span>
                        </td>
                        <td>{s.description || '—'}</td>
                        <td>
                          <div style={{ display: 'flex', gap: 5 }}>
                            <button type="button" className="btn-icon" onClick={() => openStrategyForm(s)}><Edit2 size={13} /></button>
                            <button
                              type="button"
                              className="btn-icon"
                              onClick={async () => {
                                if (!user?.id) return;
                                await deleteStrategy(user.id, s.id);
                                showToast('Strategy deleted', 'success');
                                await refreshAll();
                              }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'DATA' && (
        <div className="grid-2">
          <div className="card">
            <div className="card-header"><h3>Export & Full Backup</h3></div>
            <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                Download a complete JSON snapshot of all trades, executions, brokers, strategies,
                psychology notes, watchlists, settings, and document metadata.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <button type="button" className="btn btn-primary" onClick={handleDownloadBackup}>
                  <Download size={15} /> Download Full JSON Backup
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={async () => {
                    const rep = buildReportData('COMPLETE_HISTORY', computedTrades, strategies, journalEntries, 'All Time');
                    await exportReportFile(rep, 'CSV', 'equityledger-all-trades');
                  }}
                >
                  <Database size={15} /> Export Trades CSV
                </button>
              </div>
              <div className="alert alert-info" style={{ marginTop: 6, marginBottom: 0 }}>
                <div>
                  <strong>Free-Tier Backup Note:</strong> Supabase Free Tier includes 500 MB database
                  and 1 GB private file storage without automatic point-in-time recovery. Keep
                  periodic JSON backups and local copies of uploaded broker PDFs/CSVs.
                </div>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header"><h3>Restore from JSON Backup</h3></div>
            <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                Restore records from a previously exported EquityLedger JSON backup. Validation and
                duplicate protection prevent accidental corruption.
              </p>
              <div className="field">
                <label>Restore Mode</label>
                <select
                  className="select"
                  value={restoreMode}
                  onChange={(e) =>
                    setRestoreMode(e.target.value as 'MERGE_SKIP_EXISTING' | 'OVERWRITE_MATCHING')
                  }
                >
                  <option value="MERGE_SKIP_EXISTING">Safe Merge (Skip existing matching IDs)</option>
                  <option value="OVERWRITE_MATCHING">Overwrite matching IDs & settings</option>
                </select>
              </div>
              <input
                ref={restoreInputRef}
                type="file"
                accept=".json"
                style={{ display: 'none' }}
                onChange={(e) => void handleSelectRestoreFile(e.target.files?.[0])}
              />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => restoreInputRef.current?.click()}
              >
                <Upload size={15} /> Select Backup JSON File
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Broker Modal */}
      <Modal
        open={brokerModal}
        onClose={() => setBrokerModal(false)}
        title={editingBroker ? `Edit Broker — ${editingBroker.name}` : 'Add Broker Charge Profile'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setBrokerModal(false)}>Cancel</button>
            <button type="submit" form="broker-form" className="btn btn-primary">Save Broker</button>
          </>
        }
      >
        <form id="broker-form" onSubmit={(e) => void handleSaveBroker(e)} className="form-grid-3">
          <div className="field">
            <label>Broker Name *</label>
            <input type="text" className="input" required value={bName} onChange={(e) => setBName(e.target.value)} />
          </div>
          <div className="field">
            <label>Short Code *</label>
            <input type="text" className="input" required value={bCode} onChange={(e) => setBCode(e.target.value.toUpperCase())} />
          </div>
          <div className="field">
            <label>Brokerage Type</label>
            <select className="select" value={bType} onChange={(e) => setBType(e.target.value as BrokerageType)}>
              <option value="FLAT">Flat per order (₹)</option>
              <option value="PERCENTAGE">Percentage (%)</option>
              <option value="ZERO">Zero Brokerage</option>
            </select>
          </div>
          <div className="field">
            <label>Brokerage Value</label>
            <input type="number" step="0.0001" className="input" value={bVal} onChange={(e) => setBVal(e.target.value)} />
          </div>
          <div className="field">
            <label>Max Brokerage Cap (₹)</label>
            <input type="number" step="0.01" className="input" value={bMax} onChange={(e) => setBMax(e.target.value)} />
          </div>
          <div className="field">
            <label>Effective From Date</label>
            <input type="date" className="input" value={bEffDate} onChange={(e) => setBEffDate(e.target.value)} />
          </div>
          <div className="field">
            <label>STT Intraday Sell (%)</label>
            <input type="number" step="0.0001" className="input" value={bSttIntra} onChange={(e) => setBSttIntra(e.target.value)} />
          </div>
          <div className="field">
            <label>STT Delivery (%)</label>
            <input type="number" step="0.0001" className="input" value={bSttDel} onChange={(e) => setBSttDel(e.target.value)} />
          </div>
          <div className="field">
            <label>NSE Txn (%)</label>
            <input type="number" step="0.00001" className="input" value={bNse} onChange={(e) => setBNse(e.target.value)} />
          </div>
          <div className="field">
            <label>BSE Txn (%)</label>
            <input type="number" step="0.00001" className="input" value={bBse} onChange={(e) => setBBse(e.target.value)} />
          </div>
          <div className="field">
            <label>SEBI Charges (%)</label>
            <input type="number" step="0.00001" className="input" value={bSebi} onChange={(e) => setBSebi(e.target.value)} />
          </div>
          <div className="field">
            <label>GST (%)</label>
            <input type="number" step="0.01" className="input" value={bGst} onChange={(e) => setBGst(e.target.value)} />
          </div>
          <div className="field">
            <label>Stamp Duty Delivery (%)</label>
            <input type="number" step="0.0001" className="input" value={bStampDel} onChange={(e) => setBStampDel(e.target.value)} />
          </div>
          <div className="field">
            <label>Stamp Duty Intraday (%)</label>
            <input type="number" step="0.0001" className="input" value={bStampIntra} onChange={(e) => setBStampIntra(e.target.value)} />
          </div>
          <div className="field">
            <label>DP Charge / Sell (₹)</label>
            <input type="number" step="0.01" className="input" value={bDp} onChange={(e) => setBDp(e.target.value)} />
          </div>
          <label className="full-span" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem' }}>
            <input type="checkbox" checked={bDefault} onChange={(e) => setBDefault(e.target.checked)} />
            Set as default broker profile
          </label>
        </form>
      </Modal>

      {/* Strategy Modal */}
      <Modal
        open={stratModal}
        onClose={() => setStratModal(false)}
        title={editingStrat ? `Edit Strategy — ${editingStrat.name}` : 'Add Trading Strategy'}
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setStratModal(false)}>Cancel</button>
            <button type="submit" form="strat-form" className="btn btn-primary">Save Strategy</button>
          </>
        }
      >
        <form id="strat-form" onSubmit={(e) => void handleSaveStrategy(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="field">
            <label>Strategy Name *</label>
            <input type="text" className="input" required value={sName} onChange={(e) => setSName(e.target.value)} />
          </div>
          <div className="field">
            <label>Default Style</label>
            <select className="select" value={sStyle} onChange={(e) => setSStyle(e.target.value)}>
              <option value="">Any</option>
              <option value="INTRADAY">Intraday</option>
              <option value="SWING">Swing</option>
              <option value="POSITIONAL">Positional</option>
            </select>
          </div>
          <div className="field">
            <label>Target Risk:Reward Ratio</label>
            <input type="number" step="0.1" className="input" value={sRR} onChange={(e) => setSRR(e.target.value)} />
          </div>
          <div className="field">
            <label>Description / Rules</label>
            <textarea className="textarea" value={sDesc} onChange={(e) => setSDesc(e.target.value)} />
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem' }}>
            <input type="checkbox" checked={sActive} onChange={(e) => setSActive(e.target.checked)} />
            Active strategy
          </label>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingRestore)}
        title="Confirm Backup Restore"
        message={
          pendingRestore
            ? `Restore backup exported on ${pendingRestore.exportedAt}? Contains ${pendingRestore.data.trades.length} trade(s) and ${pendingRestore.data.trade_transactions.length} execution(s). Mode: ${restoreMode === 'MERGE_SKIP_EXISTING' ? 'Safe Merge (skip existing)' : 'Overwrite matching records'}.`
            : ''
        }
        confirmLabel="Confirm Restore"
        danger={restoreMode === 'OVERWRITE_MATCHING'}
        loading={restoring}
        onConfirm={async () => {
          if (!user?.id || !pendingRestore) return;
          setRestoring(true);
          try {
            await restoreBackupForOwner(user.id, pendingRestore, restoreMode);
            setPendingRestore(null);
            showToast('Backup restored successfully', 'success');
            await refreshAll();
          } catch (err) {
            showToast('Restore failed', 'error', err instanceof Error ? err.message : undefined);
          } finally {
            setRestoring(false);
          }
        }}
        onCancel={() => setPendingRestore(null)}
      />
    </div>
  );
}
