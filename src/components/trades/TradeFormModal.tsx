import { Plus, Trash2, Calculator } from 'lucide-react';
import { useEffect, useState } from 'react';
import { EXCHANGES, TRADING_STYLES } from '../../constants/market';
import { calculateExecutionCharges } from '../../engine/charges';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { useTradingData } from '../../hooks/useTradingData';
import { toISTDateKey } from '../../lib/formatters';
import {
  createTradeWithInitialExecutions,
  updateTrade,
  type CreateExecutionInput,
} from '../../services/tradesService';
import type { Exchange, Trade, TradeDirection, TradingStyle, TransactionType } from '../../types/domain';
import { Modal } from '../ui/Modal';

export interface TradePrefill {
  stock_name?: string;
  symbol?: string;
  exchange?: Exchange;
  trading_style?: TradingStyle;
  stop_loss?: number | null;
  target_price?: number | null;
  strategy_id?: string | null;
  entry_reasoning?: string | null;
  notes?: string | null;
}

interface DraftExecution {
  transaction_time: string;
  transaction_type: TransactionType;
  quantity: string;
  execution_price: string;
  brokerage: string;
  stt: string;
  exchange_charges: string;
  gst: string;
  sebi_charges: string;
  stamp_duty: string;
  other_charges: string;
  transaction_ref: string;
}

interface TradeFormModalProps {
  open: boolean;
  onClose: () => void;
  editingTrade?: Trade | null;
  prefill?: TradePrefill | null;
  onSaved?: (trade: Trade) => void;
}

function defaultExecutionRow(direction: TradeDirection): DraftExecution {
  const nowLocal = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 16);
  return {
    transaction_time: nowLocal,
    transaction_type: direction === 'LONG' ? 'BUY' : 'SELL',
    quantity: '',
    execution_price: '',
    brokerage: '0',
    stt: '0',
    exchange_charges: '0',
    gst: '0',
    sebi_charges: '0',
    stamp_duty: '0',
    other_charges: '0',
    transaction_ref: '',
  };
}

export function TradeFormModal({
  open,
  onClose,
  editingTrade,
  prefill,
  onSaved,
}: TradeFormModalProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { brokers, strategies, trades, userSettings, refreshAll } = useTradingData();

  const defaultBrokerId = brokers.find((b) => b.is_default)?.id ?? brokers[0]?.id ?? '';

  const [tradeDate, setTradeDate] = useState(toISTDateKey());
  const [stockName, setStockName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [exchange, setExchange] = useState<Exchange>('NSE');
  const [tradingStyle, setTradingStyle] = useState<TradingStyle>('SWING');
  const [direction, setDirection] = useState<TradeDirection>('LONG');
  const [brokerId, setBrokerId] = useState('');
  const [strategyId, setStrategyId] = useState('');
  const [setupName, setSetupName] = useState('');
  const [stopLoss, setStopLoss] = useState('');
  const [targetPrice, setTargetPrice] = useState('');
  const [riskAmount, setRiskAmount] = useState('');
  const [entryReasoning, setEntryReasoning] = useState('');
  const [exitReasoning, setExitReasoning] = useState('');
  const [notes, setNotes] = useState('');

  const [draftExecutions, setDraftExecutions] = useState<DraftExecution[]>([]);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (editingTrade) {
      setTradeDate(editingTrade.trade_date);
      setStockName(editingTrade.stock_name);
      setSymbol(editingTrade.symbol);
      setExchange(editingTrade.exchange);
      setTradingStyle(editingTrade.trading_style);
      setDirection(editingTrade.direction);
      setBrokerId(editingTrade.broker_id ?? '');
      setStrategyId(editingTrade.strategy_id ?? '');
      setSetupName(editingTrade.setup_name ?? '');
      setStopLoss(editingTrade.stop_loss !== null ? String(editingTrade.stop_loss) : '');
      setTargetPrice(editingTrade.target_price !== null ? String(editingTrade.target_price) : '');
      setRiskAmount(editingTrade.risk_amount !== null ? String(editingTrade.risk_amount) : '');
      setEntryReasoning(editingTrade.entry_reasoning ?? '');
      setExitReasoning(editingTrade.exit_reasoning ?? '');
      setNotes(editingTrade.notes ?? '');
      setDraftExecutions([]);
    } else {
      const initStyle = prefill?.trading_style ?? userSettings?.default_trading_style ?? 'SWING';
      const initExch = prefill?.exchange ?? userSettings?.default_exchange ?? 'NSE';
      setTradeDate(toISTDateKey());
      setStockName(prefill?.stock_name ?? '');
      setSymbol(prefill?.symbol ?? '');
      setExchange(initExch);
      setTradingStyle(initStyle);
      setDirection('LONG');
      setBrokerId(defaultBrokerId);
      setStrategyId(prefill?.strategy_id ?? '');
      setSetupName('');
      setStopLoss(prefill?.stop_loss != null ? String(prefill.stop_loss) : '');
      setTargetPrice(prefill?.target_price != null ? String(prefill.target_price) : '');
      setRiskAmount('');
      setEntryReasoning(prefill?.entry_reasoning ?? '');
      setExitReasoning('');
      setNotes(prefill?.notes ?? '');
      setDraftExecutions([defaultExecutionRow('LONG')]);
    }
  }, [open, editingTrade, prefill, defaultBrokerId, userSettings]);

  const handleAutoCalcRow = (idx: number) => {
    const row = draftExecutions[idx];
    const qty = Number(row.quantity);
    const price = Number(row.execution_price);
    if (!qty || qty <= 0 || !price || price <= 0) {
      showToast('Enter valid quantity & price first', 'warning');
      return;
    }
    const broker = brokers.find((b) => b.id === brokerId) ?? null;
    const chg = calculateExecutionCharges({
      broker,
      exchange,
      tradingStyle,
      transactionType: row.transaction_type,
      quantity: qty,
      executionPrice: price,
    });
    setDraftExecutions((prev) =>
      prev.map((item, i) =>
        i === idx
          ? {
              ...item,
              brokerage: String(chg.brokerage),
              stt: String(chg.stt),
              exchange_charges: String(chg.exchange_charges),
              gst: String(chg.gst),
              sebi_charges: String(chg.sebi_charges),
              stamp_duty: String(chg.stamp_duty),
              other_charges: String(chg.other_charges),
            }
          : item,
      ),
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    setErrorMsg(null);

    if (!stockName.trim() || !symbol.trim()) {
      setErrorMsg('Stock name and trading symbol are required.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        trade_date: tradeDate,
        stock_name: stockName.trim(),
        symbol: symbol.trim().toUpperCase(),
        exchange,
        trading_style: tradingStyle,
        direction,
        broker_id: brokerId || null,
        strategy_id: strategyId || null,
        setup_name: setupName.trim() || null,
        entry_date: null,
        exit_date: null,
        stop_loss: stopLoss !== '' ? Number(stopLoss) : null,
        target_price: targetPrice !== '' ? Number(targetPrice) : null,
        risk_amount: riskAmount !== '' ? Number(riskAmount) : null,
        entry_reasoning: entryReasoning.trim() || null,
        exit_reasoning: exitReasoning.trim() || null,
        notes: notes.trim() || null,
      };

      if (editingTrade) {
        const updated = await updateTrade(user.id, editingTrade.id, payload);
        showToast('Trade updated', 'success', `${updated.trade_code} (${updated.symbol})`);
        await refreshAll();
        onSaved?.(updated);
        onClose();
        return;
      }

      const parsedExecutions: CreateExecutionInput[] = [];
      for (const row of draftExecutions) {
        if (!row.quantity && !row.execution_price) continue;
        const qty = Number(row.quantity);
        const price = Number(row.execution_price);
        if (!Number.isInteger(qty) || qty <= 0 || !price || price <= 0) {
          throw new Error('Each execution row must have a positive whole-number quantity and price.');
        }
        parsedExecutions.push({
          broker_id: brokerId || null,
          transaction_time: new Date(`${row.transaction_time}:00+05:30`).toISOString(),
          symbol: symbol.trim().toUpperCase(),
          exchange,
          transaction_type: row.transaction_type,
          quantity: qty,
          execution_price: price,
          brokerage: Number(row.brokerage || 0),
          stt: Number(row.stt || 0),
          exchange_charges: Number(row.exchange_charges || 0),
          gst: Number(row.gst || 0),
          sebi_charges: Number(row.sebi_charges || 0),
          stamp_duty: Number(row.stamp_duty || 0),
          other_charges: Number(row.other_charges || 0),
          transaction_ref: row.transaction_ref.trim() || null,
          source: 'MANUAL',
          notes: null,
        });
      }

      const { trade } = await createTradeWithInitialExecutions(
        user.id,
        payload,
        parsedExecutions,
        trades,
      );
      showToast('Trade recorded', 'success', `${trade.trade_code} (${trade.symbol})`);
      await refreshAll();
      onSaved?.(trade);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save trade.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingTrade ? `Edit Trade — ${editingTrade.trade_code}` : 'Record New Equity Trade'}
      size="xl"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="trade-form" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : editingTrade ? 'Update Trade' : 'Save Trade'}
          </button>
        </>
      }
    >
      <form id="trade-form" onSubmit={(e) => void handleSubmit(e)}>
        {errorMsg && <div className="alert alert-danger">{errorMsg}</div>}

        <div className="form-grid-3" style={{ marginBottom: 16 }}>
          <div className="field">
            <label htmlFor="tf-date">Trading Date *</label>
            <input
              id="tf-date"
              type="date"
              className="input"
              required
              value={tradeDate}
              onChange={(e) => setTradeDate(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="tf-symbol">Trading Symbol *</label>
            <input
              id="tf-symbol"
              type="text"
              className="input"
              placeholder="e.g. RELIANCE, HDFCBANK"
              required
              value={symbol}
              onChange={(e) => setSymbol(e.target.value.toUpperCase())}
            />
          </div>
          <div className="field">
            <label htmlFor="tf-stock">Stock Name *</label>
            <input
              id="tf-stock"
              type="text"
              className="input"
              placeholder="e.g. Reliance Industries Ltd"
              required
              value={stockName}
              onChange={(e) => setStockName(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="tf-exch">Exchange</label>
            <select
              id="tf-exch"
              className="select"
              value={exchange}
              onChange={(e) => setExchange(e.target.value as Exchange)}
            >
              {EXCHANGES.map((ex) => (
                <option key={ex.value} value={ex.value}>
                  {ex.value}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="tf-style">Trading Style</label>
            <select
              id="tf-style"
              className="select"
              value={tradingStyle}
              onChange={(e) => setTradingStyle(e.target.value as TradingStyle)}
            >
              {TRADING_STYLES.map((st) => (
                <option key={st.value} value={st.value}>
                  {st.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="tf-dir">Direction</label>
            <select
              id="tf-dir"
              className="select"
              value={direction}
              onChange={(e) => setDirection(e.target.value as TradeDirection)}
            >
              <option value="LONG">Long (Buy first)</option>
              <option value="SHORT">Short (Sell first - Intraday)</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="tf-broker">Broker</label>
            <select
              id="tf-broker"
              className="select"
              value={brokerId}
              onChange={(e) => setBrokerId(e.target.value)}
            >
              <option value="">None / Default Rates</option>
              {brokers.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="tf-strategy">Strategy</label>
            <select
              id="tf-strategy"
              className="select"
              value={strategyId}
              onChange={(e) => setStrategyId(e.target.value)}
            >
              <option value="">Unassigned</option>
              {strategies.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="tf-setup">Setup</label>
            <input
              id="tf-setup"
              type="text"
              className="input"
              placeholder="e.g. VCP Breakout, VWAP Pullback"
              value={setupName}
              onChange={(e) => setSetupName(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="tf-sl">Stop-Loss (₹)</label>
            <input
              id="tf-sl"
              type="number"
              step="0.05"
              className="input"
              value={stopLoss}
              onChange={(e) => setStopLoss(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="tf-target">Target Price (₹)</label>
            <input
              id="tf-target"
              type="number"
              step="0.05"
              className="input"
              value={targetPrice}
              onChange={(e) => setTargetPrice(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="tf-risk">Planned Risk Amount (₹)</label>
            <input
              id="tf-risk"
              type="number"
              step="0.01"
              className="input"
              value={riskAmount}
              onChange={(e) => setRiskAmount(e.target.value)}
            />
          </div>

          <div className="field full-span">
            <label htmlFor="tf-entry-reason">Entry Reasoning</label>
            <textarea
              id="tf-entry-reason"
              className="textarea"
              placeholder="Why are you taking this trade? Volume, trend, catalyst..."
              value={entryReasoning}
              onChange={(e) => setEntryReasoning(e.target.value)}
            />
          </div>
          <div className="field full-span">
            <label htmlFor="tf-exit-reason">Exit Reasoning</label>
            <textarea
              id="tf-exit-reason"
              className="textarea"
              placeholder="Target hit, trailing SL triggered, thesis invalidated..."
              value={exitReasoning}
              onChange={(e) => setExitReasoning(e.target.value)}
            />
          </div>
          <div className="field full-span">
            <label htmlFor="tf-notes">General Notes</label>
            <textarea
              id="tf-notes"
              className="textarea"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>

        {!editingTrade && (
          <div
            style={{
              borderTop: '1px solid var(--border-subtle)',
              paddingTop: 14,
              marginTop: 6,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 10,
              }}
            >
              <div>
                <strong style={{ fontSize: '0.9rem' }}>Initial Executions (Buy / Sell Legs)</strong>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  Add one or multiple executions now, or add/edit partial exits anytime in Trade Details.
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setDraftExecutions((prev) => [...prev, defaultExecutionRow(direction)])}
              >
                <Plus size={14} /> Add Execution Leg
              </button>
            </div>

            {draftExecutions.map((row, idx) => (
              <div
                key={idx}
                style={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 8,
                  padding: 12,
                  marginBottom: 10,
                }}
              >
                <div className="form-grid-3" style={{ marginBottom: 8 }}>
                  <div className="field">
                    <label>Date & Time (IST)</label>
                    <input
                      type="datetime-local"
                      className="input"
                      value={row.transaction_time}
                      onChange={(e) =>
                        setDraftExecutions((prev) =>
                          prev.map((it, i) => (i === idx ? { ...it, transaction_time: e.target.value } : it)),
                        )
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Type</label>
                    <select
                      className="select"
                      value={row.transaction_type}
                      onChange={(e) =>
                        setDraftExecutions((prev) =>
                          prev.map((it, i) =>
                            i === idx
                              ? { ...it, transaction_type: e.target.value as TransactionType }
                              : it,
                          ),
                        )
                      }
                    >
                      <option value="BUY">BUY</option>
                      <option value="SELL">SELL</option>
                    </select>
                  </div>
                  <div className="field">
                    <label>Quantity</label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      className="input"
                      placeholder="100"
                      value={row.quantity}
                      onChange={(e) =>
                        setDraftExecutions((prev) =>
                          prev.map((it, i) => (i === idx ? { ...it, quantity: e.target.value } : it)),
                        )
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Execution Price (₹)</label>
                    <input
                      type="number"
                      step="0.05"
                      className="input"
                      placeholder="100.00"
                      value={row.execution_price}
                      onChange={(e) =>
                        setDraftExecutions((prev) =>
                          prev.map((it, i) => (i === idx ? { ...it, execution_price: e.target.value } : it)),
                        )
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Transaction Ref</label>
                    <input
                      type="text"
                      className="input"
                      placeholder="Optional order/trade ID"
                      value={row.transaction_ref}
                      onChange={(e) =>
                        setDraftExecutions((prev) =>
                          prev.map((it, i) => (i === idx ? { ...it, transaction_ref: e.target.value } : it)),
                        )
                      }
                    />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleAutoCalcRow(idx)}
                    >
                      <Calculator size={14} /> Estimate Charges
                    </button>
                    {draftExecutions.length > 1 && (
                      <button
                        type="button"
                        className="btn-icon"
                        onClick={() =>
                          setDraftExecutions((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label="Remove execution leg"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(105px, 1fr))',
                    gap: 8,
                  }}
                >
                  {(
                    [
                      ['brokerage', 'Brokerage'],
                      ['stt', 'STT'],
                      ['exchange_charges', 'Exch Chg'],
                      ['gst', 'GST'],
                      ['sebi_charges', 'SEBI'],
                      ['stamp_duty', 'Stamp Duty'],
                      ['other_charges', 'Other/DP'],
                    ] as const
                  ).map(([field, label]) => (
                    <div className="field" key={field}>
                      <label style={{ fontSize: '0.7rem' }}>{label} (₹)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        className="input"
                        value={row[field]}
                        onChange={(e) =>
                          setDraftExecutions((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, [field]: e.target.value } : it)),
                          )
                        }
                      />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </form>
    </Modal>
  );
}
