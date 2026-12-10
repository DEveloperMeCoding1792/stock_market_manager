import { describe, expect, it } from 'vitest';
import { getDateRangeForPreset, getIndianFinancialYear, formatINR } from '../../lib/formatters';
import { computeTradeMetrics } from '../../engine/executions';
import type { Trade, TradeTransaction } from '../../types/domain';
import { validateBackupFileText } from '../backupService';
import { buildReportData } from '../reportExportService';
import {
  buildStatementImportPreview,
  detectBrokerMapping,
  parseStatementFile,
} from '../statementParserService';

describe('Indian Formatters & Financial Year', () => {
  it('formats INR with Indian numbering system and signs', () => {
    expect(formatINR(123456.78)).toBe('₹1,23,456.78');
    expect(formatINR(-5000)).toBe('-₹5,000.00');
    expect(formatINR(5000, true)).toBe('+₹5,000.00');
  });

  it('computes Indian Financial Year (April to March) accurately', () => {
    expect(getIndianFinancialYear('2026-04-01')).toBe('FY 2026-27');
    expect(getIndianFinancialYear('2027-03-31')).toBe('FY 2026-27');
    expect(getIndianFinancialYear('2026-03-31')).toBe('FY 2025-26');
  });

  it('computes CURRENT_FY and PREVIOUS_FY preset ranges accurately', () => {
    const ref = new Date('2026-11-10T10:00:00+05:30');
    const curFy = getDateRangeForPreset('CURRENT_FY', ref, 4);
    expect(curFy.startDate).toBe('2026-04-01');
    expect(curFy.endDate).toBe('2027-03-31');

    const prevFy = getDateRangeForPreset('PREVIOUS_FY', ref, 4);
    expect(prevFy.startDate).toBe('2025-04-01');
    expect(prevFy.endDate).toBe('2026-03-31');
  });
});

describe('Statement Parser & Duplicate Detection', () => {
  it('auto-detects Zerodha tradebook CSV columns, parses rows, and flags duplicates', async () => {
    const csv = [
      'symbol,exchange,trade_type,quantity,price,order_execution_time,trade_id,product',
      'RELIANCE,NSE,buy,10,2500.50,2026-11-10T10:15:00+05:30,ORD-101,CNC',
      'RELIANCE,NSE,sell,10,2550.00,2026-11-11T14:20:00+05:30,ORD-102,CNC',
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv' });
    const sheet = await parseStatementFile(blob, 'csv');
    expect(sheet.detectedPreset).toBe('Zerodha Tradebook');
    expect(sheet.rawRows).toHaveLength(2);

    const existingTxns: TradeTransaction[] = [
      {
        id: 'existing-1',
        user_id: 'u1',
        trade_id: 'tr-1',
        broker_id: null,
        transaction_time: '2026-11-10T10:15:00+05:30',
        symbol: 'RELIANCE',
        exchange: 'NSE',
        transaction_type: 'BUY',
        quantity: 10,
        execution_price: 2500.5,
        brokerage: 0,
        stt: 0,
        exchange_charges: 0,
        gst: 0,
        sebi_charges: 0,
        stamp_duty: 0,
        other_charges: 0,
        total_charges: 0,
        transaction_ref: 'ORD-101',
        source: 'MANUAL',
        notes: null,
        created_at: '',
        updated_at: '',
      },
    ];

    const preview = buildStatementImportPreview(sheet.rawRows, sheet.suggestedMapping, existingTxns);
    expect(preview).toHaveLength(2);
    expect(preview[0].isDuplicate).toBe(true);
    expect(preview[0].include).toBe(false);
    expect(preview[1].isDuplicate).toBe(false);
    expect(preview[1].include).toBe(true);
    expect(preview[1].tradingStyle).toBe('SWING');
  });

  it('detects Angel One / Upstox style headers', () => {
    const { preset, mapping } = detectBrokerMapping([
      'Scrip',
      'Exchange',
      'Buy/Sell',
      'Qty',
      'Rate',
      'Trade Date',
    ]);
    expect(preset).toBe('Angel One / Upstox Tradebook');
    expect(mapping.symbol).toBe('Scrip');
    expect(mapping.transactionType).toBe('Buy/Sell');
  });
});

describe('Reports & Backup Validation', () => {
  it('reconciles report totals with computed trade totals', () => {
    const trade: Trade = {
      id: 't1',
      user_id: 'u1',
      trade_code: 'TRD-0001',
      trade_date: '2026-11-10',
      stock_name: 'TCS',
      symbol: 'TCS',
      exchange: 'NSE',
      market_segment: 'EQUITY',
      currency: 'INR',
      trading_style: 'INTRADAY',
      direction: 'LONG',
      broker_id: null,
      strategy_id: null,
      setup_name: null,
      entry_date: null,
      exit_date: null,
      stop_loss: null,
      target_price: null,
      risk_amount: null,
      entry_reasoning: null,
      exit_reasoning: null,
      notes: null,
      status: 'CLOSED',
      created_at: '',
      updated_at: '',
    };
    const txns: TradeTransaction[] = [
      {
        id: 'x1',
        user_id: 'u1',
        trade_id: 't1',
        broker_id: null,
        transaction_time: '2026-11-10T09:30:00+05:30',
        symbol: 'TCS',
        exchange: 'NSE',
        transaction_type: 'BUY',
        quantity: 10,
        execution_price: 4000,
        brokerage: 20,
        stt: 0,
        exchange_charges: 1,
        gst: 3.78,
        sebi_charges: 0.04,
        stamp_duty: 1.2,
        other_charges: 0,
        total_charges: 26.02,
        transaction_ref: null,
        source: 'MANUAL',
        notes: null,
        created_at: '',
        updated_at: '',
      },
      {
        id: 'x2',
        user_id: 'u1',
        trade_id: 't1',
        broker_id: null,
        transaction_time: '2026-11-10T14:30:00+05:30',
        symbol: 'TCS',
        exchange: 'NSE',
        transaction_type: 'SELL',
        quantity: 10,
        execution_price: 4050,
        brokerage: 20,
        stt: 10.13,
        exchange_charges: 1,
        gst: 3.78,
        sebi_charges: 0.04,
        stamp_duty: 0,
        other_charges: 0,
        total_charges: 34.95,
        transaction_ref: null,
        source: 'MANUAL',
        notes: null,
        created_at: '',
        updated_at: '',
      },
    ];
    const computed = [computeTradeMetrics(trade, txns)];
    const pnlReport = buildReportData('PNL', computed, [], [], 'Nov 2026');
    expect(pnlReport.rows).toHaveLength(1);
    expect(pnlReport.rows[0][9]).toBe(500); // Gross P&L
    expect(pnlReport.rows[0][10]).toBe(60.97); // Charges
    expect(pnlReport.rows[0][11]).toBe(439.03); // Net P&L
  });

  it('rejects malformed backup JSON and accepts valid schemaVersion 1 backup', () => {
    expect(() => validateBackupFileText('{invalid')).toThrow();
    expect(() => validateBackupFileText('{"schemaVersion":99}')).toThrow();

    const valid = validateBackupFileText(
      JSON.stringify({
        schemaVersion: 1,
        exportedAt: '2026-12-10T10:00:00Z',
        currency: 'INR',
        data: {
          brokers: [],
          strategies: [],
          trades: [],
          trade_transactions: [],
          stock_prices: [],
          daily_journal: [],
          watchlists: [],
          watchlist_items: [],
          risk_settings: null,
          user_settings: null,
          trade_documents_metadata: [],
          document_trade_mappings: [],
        },
      }),
    );
    expect(valid.schemaVersion).toBe(1);
  });
});
