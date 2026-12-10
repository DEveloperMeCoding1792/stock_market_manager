import { Calculator } from 'lucide-react';
import { useEffect, useState } from 'react';
import { calculateExecutionCharges } from '../../engine/charges';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { useTradingData } from '../../hooks/useTradingData';
import { addExecutionToTrade, updateExecution } from '../../services/tradesService';
import type { Trade, TradeTransaction, TransactionType } from '../../types/domain';
import { Modal } from '../ui/Modal';

interface ExecutionFormModalProps {
  open: boolean;
  onClose: () => void;
  trade: Trade;
  tradeTransactions: TradeTransaction[];
  editingExecution?: TradeTransaction | null;
}

export function ExecutionFormModal({
  open,
  onClose,
  trade,
  tradeTransactions,
  editingExecution,
}: ExecutionFormModalProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { brokers, refreshAll } = useTradingData();

  const [transactionTime, setTransactionTime] = useState('');
  const [transactionType, setTransactionType] = useState<TransactionType>('BUY');
  const [quantity, setQuantity] = useState('');
  const [executionPrice, setExecutionPrice] = useState('');
  const [brokerId, setBrokerId] = useState('');
  const [brokerage, setBrokerage] = useState('0');
  const [stt, setStt] = useState('0');
  const [exchangeCharges, setExchangeCharges] = useState('0');
  const [gst, setGst] = useState('0');
  const [sebiCharges, setSebiCharges] = useState('0');
  const [stampDuty, setStampDuty] = useState('0');
  const [otherCharges, setOtherCharges] = useState('0');
  const [transactionRef, setTransactionRef] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (editingExecution) {
      const istIso = new Date(
        new Date(editingExecution.transaction_time).getTime() + 5.5 * 3600 * 1000,
      )
        .toISOString()
        .slice(0, 16);
      setTransactionTime(istIso);
      setTransactionType(editingExecution.transaction_type);
      setQuantity(String(editingExecution.quantity));
      setExecutionPrice(String(editingExecution.execution_price));
      setBrokerId(editingExecution.broker_id ?? trade.broker_id ?? '');
      setBrokerage(String(editingExecution.brokerage));
      setStt(String(editingExecution.stt));
      setExchangeCharges(String(editingExecution.exchange_charges));
      setGst(String(editingExecution.gst));
      setSebiCharges(String(editingExecution.sebi_charges));
      setStampDuty(String(editingExecution.stamp_duty));
      setOtherCharges(String(editingExecution.other_charges));
      setTransactionRef(editingExecution.transaction_ref ?? '');
      setNotes(editingExecution.notes ?? '');
    } else {
      const nowIst = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 16);
      setTransactionTime(nowIst);
      setTransactionType(trade.direction === 'LONG' ? 'SELL' : 'BUY');
      setQuantity('');
      setExecutionPrice('');
      setBrokerId(trade.broker_id ?? '');
      setBrokerage('0');
      setStt('0');
      setExchangeCharges('0');
      setGst('0');
      setSebiCharges('0');
      setStampDuty('0');
      setOtherCharges('0');
      setTransactionRef('');
      setNotes('');
    }
  }, [open, editingExecution, trade]);

  const handleAutoEstimate = () => {
    const qty = Number(quantity);
    const price = Number(executionPrice);
    if (!qty || qty <= 0 || !price || price <= 0) {
      showToast('Enter quantity and price first', 'warning');
      return;
    }
    const broker = brokers.find((b) => b.id === brokerId) ?? null;
    const chg = calculateExecutionCharges({
      broker,
      exchange: trade.exchange,
      tradingStyle: trade.trading_style,
      transactionType,
      quantity: qty,
      executionPrice: price,
    });
    setBrokerage(String(chg.brokerage));
    setStt(String(chg.stt));
    setExchangeCharges(String(chg.exchange_charges));
    setGst(String(chg.gst));
    setSebiCharges(String(chg.sebi_charges));
    setStampDuty(String(chg.stamp_duty));
    setOtherCharges(String(chg.other_charges));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    setErrorMsg(null);

    const qty = Number(quantity);
    const price = Number(executionPrice);
    if (!Number.isInteger(qty) || qty <= 0 || !price || price <= 0) {
      setErrorMsg('Quantity must be a positive whole number and price must be > 0.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        broker_id: brokerId || null,
        transaction_time: new Date(`${transactionTime}:00+05:30`).toISOString(),
        symbol: trade.symbol,
        exchange: trade.exchange,
        transaction_type: transactionType,
        quantity: qty,
        execution_price: price,
        brokerage: Number(brokerage || 0),
        stt: Number(stt || 0),
        exchange_charges: Number(exchangeCharges || 0),
        gst: Number(gst || 0),
        sebi_charges: Number(sebiCharges || 0),
        stamp_duty: Number(stampDuty || 0),
        other_charges: Number(otherCharges || 0),
        transaction_ref: transactionRef.trim() || null,
        source: editingExecution?.source ?? ('MANUAL' as const),
        notes: notes.trim() || null,
      };

      if (editingExecution) {
        await updateExecution(user.id, trade, tradeTransactions, editingExecution.id, payload);
        showToast('Execution updated', 'success');
      } else {
        await addExecutionToTrade(user.id, trade, tradeTransactions, payload);
        showToast('Execution added', 'success');
      }
      await refreshAll();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save execution.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingExecution ? `Edit Execution — ${trade.symbol}` : `Add Execution — ${trade.symbol}`}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="exec-form" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : editingExecution ? 'Update Execution' : 'Add Execution'}
          </button>
        </>
      }
    >
      <form id="exec-form" onSubmit={(e) => void handleSubmit(e)}>
        {errorMsg && <div className="alert alert-danger">{errorMsg}</div>}
        <div className="form-grid" style={{ marginBottom: 14 }}>
          <div className="field">
            <label>Date & Time (IST) *</label>
            <input
              type="datetime-local"
              className="input"
              required
              value={transactionTime}
              onChange={(e) => setTransactionTime(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Transaction Type *</label>
            <select
              className="select"
              value={transactionType}
              onChange={(e) => setTransactionType(e.target.value as TransactionType)}
            >
              <option value="BUY">BUY</option>
              <option value="SELL">SELL</option>
            </select>
          </div>
          <div className="field">
            <label>Quantity *</label>
            <input
              type="number"
              min="1"
              step="1"
              className="input"
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Execution Price (₹) *</label>
            <input
              type="number"
              step="0.05"
              className="input"
              required
              value={executionPrice}
              onChange={(e) => setExecutionPrice(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Broker Profile</label>
            <select
              className="select"
              value={brokerId}
              onChange={(e) => setBrokerId(e.target.value)}
            >
              <option value="">Default Indian Equity Rates</option>
              {brokers.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Transaction Reference</label>
            <input
              type="text"
              className="input"
              placeholder="Exchange / Broker Order ID"
              value={transactionRef}
              onChange={(e) => setTransactionRef(e.target.value)}
            />
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 8,
          }}
        >
          <strong style={{ fontSize: '0.84rem' }}>Charges Breakdown (₹)</strong>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleAutoEstimate}>
            <Calculator size={14} /> Auto-Calculate Charges
          </button>
        </div>

        <div className="form-grid-3" style={{ marginBottom: 12 }}>
          <div className="field">
            <label>Brokerage</label>
            <input type="number" step="0.01" min="0" className="input" value={brokerage} onChange={(e) => setBrokerage(e.target.value)} />
          </div>
          <div className="field">
            <label>STT</label>
            <input type="number" step="0.01" min="0" className="input" value={stt} onChange={(e) => setStt(e.target.value)} />
          </div>
          <div className="field">
            <label>Exchange Charges</label>
            <input type="number" step="0.01" min="0" className="input" value={exchangeCharges} onChange={(e) => setExchangeCharges(e.target.value)} />
          </div>
          <div className="field">
            <label>GST (18%)</label>
            <input type="number" step="0.01" min="0" className="input" value={gst} onChange={(e) => setGst(e.target.value)} />
          </div>
          <div className="field">
            <label>SEBI Charges</label>
            <input type="number" step="0.01" min="0" className="input" value={sebiCharges} onChange={(e) => setSebiCharges(e.target.value)} />
          </div>
          <div className="field">
            <label>Stamp Duty</label>
            <input type="number" step="0.01" min="0" className="input" value={stampDuty} onChange={(e) => setStampDuty(e.target.value)} />
          </div>
          <div className="field">
            <label>Other / DP Charges</label>
            <input type="number" step="0.01" min="0" className="input" value={otherCharges} onChange={(e) => setOtherCharges(e.target.value)} />
          </div>
        </div>

        <div className="field">
          <label>Notes</label>
          <input type="text" className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
      </form>
    </Modal>
  );
}
