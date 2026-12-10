import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { useTradingData } from '../../hooks/useTradingData';
import { toISTDateKey } from '../../lib/formatters';
import {
  downloadPrivateDocumentBlob,
  linkDocumentToTrade,
  markDocumentImportStatus,
} from '../../services/documentsService';
import {
  buildStatementImportPreview,
  parseStatementFile,
  type ColumnMapping,
  type ParsedStatementSheet,
  type StatementImportRow,
} from '../../services/statementParserService';
import {
  createTradeWithInitialExecutions,
  type CreateExecutionInput,
} from '../../services/tradesService';
import type { Exchange, TradeDocument, TradingStyle, TransactionType } from '../../types/domain';
import { Modal } from '../ui/Modal';

interface StatementImportModalProps {
  document: TradeDocument | null;
  onClose: () => void;
}

export function StatementImportModal({ document: doc, onClose }: StatementImportModalProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { transactions, trades, userSettings, refreshAll } = useTradingData();

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<ParsedStatementSheet | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [rows, setRows] = useState<StatementImportRow[]>([]);
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    if (!doc) return;
    let active = true;
    setLoading(true);
    setError(null);
    setConfirmed(false);

    (async () => {
      try {
        const blob = await downloadPrivateDocumentBlob(doc.storage_path);
        const parsed = await parseStatementFile(blob, doc.file_ext);
        if (!active) return;
        setSheet(parsed);
        setMapping(parsed.suggestedMapping);
        setRows(
          buildStatementImportPreview(
            parsed.rawRows,
            parsed.suggestedMapping,
            transactions,
            userSettings?.default_exchange ?? 'NSE',
            userSettings?.default_trading_style ?? 'SWING',
          ),
        );
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to parse statement.');
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [doc]);

  const rebuildPreview = (nextMapping: ColumnMapping) => {
    setMapping(nextMapping);
    if (!sheet) return;
    setRows(
      buildStatementImportPreview(
        sheet.rawRows,
        nextMapping,
        transactions,
        userSettings?.default_exchange ?? 'NSE',
        userSettings?.default_trading_style ?? 'SWING',
      ),
    );
  };

  const selectedRows = rows.filter((r) => r.include && r.errors.length === 0);

  const handleConfirmImport = async () => {
    if (!user?.id || !doc || !confirmed || selectedRows.length === 0) return;
    setSaving(true);
    setError(null);

    try {
      // Group selected executions by (symbol, exchange, IST trade_date, tradingStyle) into logical trades
      const groups = new Map<string, StatementImportRow[]>();
      for (const r of selectedRows) {
        const dateKey = toISTDateKey(r.transactionTime);
        const key = `${r.symbol}|${r.exchange}|${dateKey}|${r.tradingStyle}`;
        const list = groups.get(key) ?? [];
        list.push(r);
        groups.set(key, list);
      }

      let currentTrades = [...trades];
      let savedCount = 0;

      for (const groupRows of groups.values()) {
        const first = groupRows[0];
        const dateKey = toISTDateKey(first.transactionTime);
        const sorted = [...groupRows].sort((a, b) =>
          a.transactionTime.localeCompare(b.transactionTime),
        );
        const direction = sorted[0].transactionType === 'SELL' ? 'SHORT' : 'LONG';

        const execInputs: CreateExecutionInput[] = sorted.map((r) => ({
          broker_id: doc.broker_id,
          transaction_time: r.transactionTime,
          symbol: r.symbol,
          exchange: r.exchange,
          transaction_type: r.transactionType,
          quantity: r.quantity,
          execution_price: r.executionPrice,
          brokerage: r.brokerage,
          stt: r.stt,
          exchange_charges: r.exchangeCharges,
          gst: r.gst,
          sebi_charges: r.sebiCharges,
          stamp_duty: r.stampDuty,
          other_charges: r.otherCharges,
          transaction_ref: r.transactionRef || null,
          source: doc.file_ext.toLowerCase() === 'xlsx' ? 'XLSX_IMPORT' : 'CSV_IMPORT',
          notes: `Imported from ${doc.file_name}`,
        }));

        const { trade } = await createTradeWithInitialExecutions(
          user.id,
          {
            trade_date: dateKey,
            stock_name: first.stockName || first.symbol,
            symbol: first.symbol,
            exchange: first.exchange,
            trading_style: first.tradingStyle,
            direction,
            broker_id: doc.broker_id,
            strategy_id: null,
            setup_name: null,
            entry_date: null,
            exit_date: null,
            stop_loss: null,
            target_price: null,
            risk_amount: null,
            entry_reasoning: null,
            exit_reasoning: null,
            notes: `Imported from statement: ${doc.title}`,
          },
          execInputs,
          currentTrades,
        );
        currentTrades = [trade, ...currentTrades];
        await linkDocumentToTrade(user.id, doc.id, trade.id).catch(() => {});
        savedCount += execInputs.length;
      }

      const importStatus = selectedRows.length === rows.length ? 'IMPORTED' : 'PARTIAL';
      await markDocumentImportStatus(user.id, doc.id, importStatus);
      showToast(
        `Imported ${savedCount} executions`,
        'success',
        `Grouped into ${groups.size} trade(s) and linked to "${doc.title}".`,
      );
      await refreshAll();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setSaving(false);
    }
  };

  if (!doc) return null;

  return (
    <Modal
      open={Boolean(doc)}
      onClose={onClose}
      title={`Statement Review & Import — ${doc.title}`}
      size="xl"
      footer={
        <>
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              marginRight: 'auto',
              fontSize: '0.82rem',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            <span>
              I have reviewed the {selectedRows.length} selected row(s) and confirm importing them.
            </span>
          </label>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!confirmed || selectedRows.length === 0 || saving}
            onClick={() => void handleConfirmImport()}
          >
            <CheckCircle2 size={15} />
            {saving ? 'Importing...' : `Confirm & Import (${selectedRows.length})`}
          </button>
        </>
      }
    >
      {loading && <div className="skeleton-line" style={{ height: 280 }} />}
      {error && <div className="alert alert-danger">{error}</div>}

      {!loading && sheet && mapping && (
        <div>
          <div className="alert alert-info" style={{ marginBottom: 14 }}>
            Detected format: <strong>{sheet.detectedPreset}</strong> · {rows.length} row(s) parsed.
            Adjust column mapping or edit rows inline below before confirming. Original statement
            remains preserved in private storage.
          </div>

          <div
            style={{
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 8,
              padding: 12,
              marginBottom: 14,
            }}
          >
            <div style={{ fontWeight: 600, fontSize: '0.83rem', marginBottom: 8 }}>
              Column Mapping
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                gap: 8,
              }}
            >
              {(
                [
                  ['symbol', 'Symbol *'],
                  ['transactionType', 'BUY/SELL *'],
                  ['quantity', 'Quantity *'],
                  ['price', 'Price *'],
                  ['executionTime', 'Exec Date/Time *'],
                  ['exchange', 'Exchange'],
                  ['transactionRef', 'Ref / Order ID'],
                  ['brokerage', 'Brokerage'],
                  ['stt', 'STT'],
                ] as const
              ).map(([key, label]) => (
                <div className="field" key={key}>
                  <label style={{ fontSize: '0.72rem' }}>{label}</label>
                  <select
                    className="select"
                    value={mapping[key] ?? ''}
                    onChange={(e) => rebuildPreview({ ...mapping, [key]: e.target.value })}
                  >
                    <option value="">-- Not mapped --</option>
                    {sheet.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>

          <div className="table-wrap" style={{ maxHeight: '48vh', border: '1px solid var(--border-subtle)', borderRadius: 6 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Import</th>
                  <th>#</th>
                  <th>Symbol</th>
                  <th>Exch</th>
                  <th>Style</th>
                  <th>Side</th>
                  <th>Qty</th>
                  <th>Price (₹)</th>
                  <th>Ref</th>
                  <th>Status / Warnings</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, idx) => (
                  <tr key={row.rowIndex}>
                    <td>
                      <input
                        type="checkbox"
                        checked={row.include}
                        disabled={row.errors.length > 0}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, include: e.target.checked } : r,
                            ),
                          )
                        }
                      />
                    </td>
                    <td className="mono">{row.rowIndex}</td>
                    <td>
                      <input
                        type="text"
                        className="input"
                        style={{ minWidth: 95, padding: '4px 7px' }}
                        value={row.symbol}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, symbol: e.target.value.toUpperCase() } : r,
                            ),
                          )
                        }
                      />
                    </td>
                    <td>
                      <select
                        className="select"
                        style={{ minWidth: 74, padding: '4px 6px' }}
                        value={row.exchange}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, exchange: e.target.value as Exchange } : r,
                            ),
                          )
                        }
                      >
                        <option value="NSE">NSE</option>
                        <option value="BSE">BSE</option>
                      </select>
                    </td>
                    <td>
                      <select
                        className="select"
                        style={{ minWidth: 100, padding: '4px 6px' }}
                        value={row.tradingStyle}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r, i) =>
                              i === idx
                                ? { ...r, tradingStyle: e.target.value as TradingStyle }
                                : r,
                            ),
                          )
                        }
                      >
                        <option value="INTRADAY">INTRADAY</option>
                        <option value="SWING">SWING</option>
                        <option value="POSITIONAL">POSITIONAL</option>
                      </select>
                    </td>
                    <td>
                      <select
                        className="select"
                        style={{ minWidth: 76, padding: '4px 6px' }}
                        value={row.transactionType}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r, i) =>
                              i === idx
                                ? { ...r, transactionType: e.target.value as TransactionType }
                                : r,
                            ),
                          )
                        }
                      >
                        <option value="BUY">BUY</option>
                        <option value="SELL">SELL</option>
                      </select>
                    </td>
                    <td>
                      <input
                        type="number"
                        className="input"
                        style={{ width: 78, padding: '4px 7px' }}
                        value={row.quantity}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, quantity: Number(e.target.value) } : r,
                            ),
                          )
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        step="0.05"
                        className="input"
                        style={{ width: 92, padding: '4px 7px' }}
                        value={row.executionPrice}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, executionPrice: Number(e.target.value) } : r,
                            ),
                          )
                        }
                      />
                    </td>
                    <td className="mono" style={{ fontSize: '0.75rem' }}>
                      {row.transactionRef || '—'}
                    </td>
                    <td style={{ fontSize: '0.75rem', maxWidth: 260 }}>
                      {row.errors.length > 0 ? (
                        <span className="text-loss">{row.errors.join(' ')}</span>
                      ) : row.isDuplicate ? (
                        <span className="text-warning" style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                          <AlertTriangle size={13} /> {row.warnings.join(' ')}
                        </span>
                      ) : (
                        <span className="text-profit">Ready</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Modal>
  );
}
