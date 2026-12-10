import { describe, expect, it } from 'vitest';
import type { RiskSettings, StockPrice, Trade, TradeTransaction, TradingStrategy } from '../../types/domain';
import { calculateExecutionCharges } from '../charges';
import { computePositionsFromTrades, computeTradeMetrics } from '../executions';
import {
  buildEquityCurve,
  computePerformanceMetrics,
  groupPerformanceByStrategy,
  groupPnlByPeriod,
} from '../metrics';
import { computeRiskUtilization } from '../risk';

function makeTrade(overrides: Partial<Trade> = {}): Trade {
  return {
    id: 'trade-1',
    user_id: 'user-1',
    trade_code: 'TRD-0001',
    trade_date: '2026-11-10',
    stock_name: 'Reliance Industries',
    symbol: 'RELIANCE',
    exchange: 'NSE',
    market_segment: 'EQUITY',
    currency: 'INR',
    trading_style: 'SWING',
    direction: 'LONG',
    broker_id: null,
    strategy_id: null,
    setup_name: 'Breakout',
    entry_date: '2026-11-10T09:30:00+05:30',
    exit_date: null,
    stop_loss: 95,
    target_price: 120,
    risk_amount: 500,
    entry_reasoning: null,
    exit_reasoning: null,
    notes: null,
    status: 'OPEN',
    created_at: '2026-11-10T09:30:00Z',
    updated_at: '2026-11-10T09:30:00Z',
    ...overrides,
  };
}

function makeTxn(overrides: Partial<TradeTransaction> = {}): TradeTransaction {
  return {
    id: 'tx-1',
    user_id: 'user-1',
    trade_id: 'trade-1',
    broker_id: null,
    transaction_time: '2026-11-10T09:30:00+05:30',
    symbol: 'RELIANCE',
    exchange: 'NSE',
    transaction_type: 'BUY',
    quantity: 100,
    execution_price: 100,
    brokerage: 0,
    stt: 0,
    exchange_charges: 0,
    gst: 0,
    sebi_charges: 0,
    stamp_duty: 0,
    other_charges: 0,
    total_charges: 0,
    transaction_ref: null,
    source: 'MANUAL',
    notes: null,
    created_at: '2026-11-10T09:30:00Z',
    updated_at: '2026-11-10T09:30:00Z',
    ...overrides,
  };
}

describe('Financial Calculation Engine - Executions & Partial Exits', () => {
  it('computes exact partial exit breakdown for BUY 100 @ 100, SELL 40 @ 110, SELL 60 @ 115', () => {
    const trade = makeTrade();
    const txns = [
      makeTxn({
        id: 't1',
        transaction_time: '2026-11-10T09:30:00+05:30',
        transaction_type: 'BUY',
        quantity: 100,
        execution_price: 100,
      }),
      makeTxn({
        id: 't2',
        transaction_time: '2026-11-11T10:15:00+05:30',
        transaction_type: 'SELL',
        quantity: 40,
        execution_price: 110,
      }),
      makeTxn({
        id: 't3',
        transaction_time: '2026-11-12T14:00:00+05:30',
        transaction_type: 'SELL',
        quantity: 60,
        execution_price: 115,
      }),
    ];

    const computed = computeTradeMetrics(trade, txns);
    expect(computed.derivedStatus).toBe('CLOSED');
    expect(computed.openQty).toBe(0);
    expect(computed.remainingCostBasis).toBe(0);
    expect(computed.avgEntryPrice).toBe(100);
    expect(computed.avgExitPrice).toBe(113);
    expect(computed.partialExits).toHaveLength(2);
    expect(computed.partialExits[0].grossPnl).toBe(400);
    expect(computed.partialExits[0].remainingQtyAfter).toBe(60);
    expect(computed.partialExits[0].remainingCostBasisAfter).toBe(6000);
    expect(computed.partialExits[1].grossPnl).toBe(900);
    expect(computed.partialExits[1].remainingQtyAfter).toBe(0);
    expect(computed.grossRealizedPnl).toBe(1300);
    expect(computed.netRealizedPnl).toBe(1300);
    expect(computed.plannedRiskReward).toBe(4); // (120-100)/(100-95) = 4
  });

  it('supports averaging into a long position and proportional charge allocation', () => {
    const trade = makeTrade();
    const txns = [
      makeTxn({
        id: 't1',
        transaction_time: '2026-11-10T09:30:00+05:30',
        transaction_type: 'BUY',
        quantity: 100,
        execution_price: 100,
        total_charges: 100,
      }),
      makeTxn({
        id: 't2',
        transaction_time: '2026-11-10T11:30:00+05:30',
        transaction_type: 'BUY',
        quantity: 100,
        execution_price: 120,
        total_charges: 100,
      }),
      makeTxn({
        id: 't3',
        transaction_time: '2026-11-11T10:00:00+05:30',
        transaction_type: 'SELL',
        quantity: 50,
        execution_price: 130,
        total_charges: 50,
      }),
    ];

    const price: StockPrice = {
      id: 'sp-1',
      user_id: 'user-1',
      symbol: 'RELIANCE',
      exchange: 'NSE',
      current_price: 125,
      price_updated_at: '2026-11-11T15:30:00Z',
      source: 'MANUAL',
      notes: null,
      created_at: '2026-11-11T15:30:00Z',
      updated_at: '2026-11-11T15:30:00Z',
    };

    const computed = computeTradeMetrics(trade, txns, price);
    expect(computed.derivedStatus).toBe('PARTIAL');
    expect(computed.avgEntryPrice).toBe(110);
    expect(computed.openQty).toBe(150);
    expect(computed.remainingCostBasis).toBe(16500); // 150 * 110
    expect(computed.grossRealizedPnl).toBe(1000); // 50 * (130 - 110)
    // Entry charges 200 -> 50/200 = 50 allocated + 50 sell charges = 100
    expect(computed.allocatedClosedCharges).toBe(100);
    expect(computed.netRealizedPnl).toBe(900);
    // Unrealized: 150 * 125 - 16500 = 18750 - 16500 = 2250
    expect(computed.grossUnrealizedPnl).toBe(2250);
  });

  it('computes short intraday sell-first buy-to-cover accurately', () => {
    const trade = makeTrade({ trading_style: 'INTRADAY', direction: 'SHORT', stop_loss: 510, target_price: 470 });
    const txns = [
      makeTxn({
        id: 's1',
        transaction_time: '2026-11-10T09:20:00+05:30',
        transaction_type: 'SELL',
        quantity: 100,
        execution_price: 500,
        total_charges: 25,
      }),
      makeTxn({
        id: 'b1',
        transaction_time: '2026-11-10T14:30:00+05:30',
        transaction_type: 'BUY',
        quantity: 100,
        execution_price: 480,
        total_charges: 25,
      }),
    ];

    const computed = computeTradeMetrics(trade, txns);
    expect(computed.derivedStatus).toBe('CLOSED');
    expect(computed.grossRealizedPnl).toBe(2000);
    expect(computed.netRealizedPnl).toBe(1950);
    expect(computed.hasInvalidSequence).toBe(false);
    expect(computed.sequenceWarnings).toHaveLength(0);
  });

  it('flags invalid execution sequence when exit qty exceeds open qty', () => {
    const trade = makeTrade();
    const txns = [
      makeTxn({ id: 't1', transaction_type: 'BUY', quantity: 50, execution_price: 100 }),
      makeTxn({
        id: 't2',
        transaction_time: '2026-11-10T12:00:00+05:30',
        transaction_type: 'SELL',
        quantity: 80,
        execution_price: 110,
      }),
    ];

    const computed = computeTradeMetrics(trade, txns);
    expect(computed.hasInvalidSequence).toBe(true);
    expect(computed.sequenceWarnings.length).toBeGreaterThan(0);
    expect(computed.grossRealizedPnl).toBe(0);
  });

  it('avoids floating point precision issues like 0.1 + 0.2 or fractional INR paise', () => {
    const trade = makeTrade();
    const txns = [
      makeTxn({ id: 't1', transaction_type: 'BUY', quantity: 3, execution_price: 100.1 }),
      makeTxn({
        id: 't2',
        transaction_time: '2026-11-10T12:00:00+05:30',
        transaction_type: 'SELL',
        quantity: 3,
        execution_price: 100.3,
      }),
    ];

    const computed = computeTradeMetrics(trade, txns);
    expect(computed.grossRealizedPnl).toBe(0.6);
  });
});

describe('Financial Calculation Engine - Indian Statutory & Broker Charges', () => {
  it('calculates intraday NSE sell charges accurately', () => {
    const breakdown = calculateExecutionCharges({
      exchange: 'NSE',
      tradingStyle: 'INTRADAY',
      transactionType: 'SELL',
      quantity: 100,
      executionPrice: 1000, // Turnover = 1,00,000
    });

    expect(breakdown.turnover).toBe(100000);
    expect(breakdown.brokerage).toBe(20);
    expect(breakdown.stt).toBe(25); // 0.025% of 100,000 = 25
    expect(breakdown.exchange_charges).toBe(2.97); // 0.00297% of 100,000
    expect(breakdown.sebi_charges).toBe(0.1); // 0.0001% of 100,000
    expect(breakdown.stamp_duty).toBe(0); // Sell leg has zero stamp duty
    // GST = 18% of (20 + 2.97 + 0.10) = 18% of 23.07 = 4.1526 -> 4.15
    expect(breakdown.gst).toBe(4.15);
    expect(breakdown.total_charges).toBe(52.22);
  });

  it('calculates delivery NSE buy charges including stamp duty', () => {
    const breakdown = calculateExecutionCharges({
      exchange: 'NSE',
      tradingStyle: 'SWING',
      transactionType: 'BUY',
      quantity: 100,
      executionPrice: 1000,
    });

    expect(breakdown.stt).toBe(100); // 0.1% on delivery buy
    expect(breakdown.stamp_duty).toBe(15); // 0.015% on delivery buy
  });
});

describe('Financial Calculation Engine - Metrics, Positions & Risk', () => {
  it('excludes open and partial trades from win-rate and handles zero-loss safely', () => {
    const strategies: TradingStrategy[] = [
      {
        id: 'strat-1',
        user_id: 'user-1',
        name: 'VCP Breakout',
        description: null,
        default_style: 'SWING',
        target_rr: 2.5,
        is_active: true,
        created_at: '',
        updated_at: '',
      },
    ];

    const closedWin = computeTradeMetrics(
      makeTrade({ id: 'w1', trade_code: 'TRD-1', strategy_id: 'strat-1', trade_date: '2026-11-01' }),
      [
        makeTxn({
          id: 'w1-b',
          trade_id: 'w1',
          transaction_time: '2026-11-01T09:30:00+05:30',
          transaction_type: 'BUY',
          quantity: 10,
          execution_price: 100,
        }),
        makeTxn({
          id: 'w1-s',
          trade_id: 'w1',
          transaction_time: '2026-11-02T11:00:00+05:30',
          transaction_type: 'SELL',
          quantity: 10,
          execution_price: 120,
        }),
      ],
    );

    const openTrade = computeTradeMetrics(
      makeTrade({ id: 'o1', trade_code: 'TRD-2', symbol: 'TCS', strategy_id: 'strat-1', trade_date: '2026-11-03' }),
      [
        makeTxn({
          id: 'o1-b',
          trade_id: 'o1',
          symbol: 'TCS',
          transaction_time: '2026-11-03T09:30:00+05:30',
          transaction_type: 'BUY',
          quantity: 10,
          execution_price: 3000,
        }),
      ],
    );

    const metricsZeroLoss = computePerformanceMetrics([closedWin, openTrade], 100000);
    expect(metricsZeroLoss.closedTrades).toBe(1);
    expect(metricsZeroLoss.openTrades).toBe(1);
    expect(metricsZeroLoss.winRatePct).toBe(100);
    expect(metricsZeroLoss.profitFactor).toBeNull(); // Zero losses -> infinite handled safely as null

    const closedLoss = computeTradeMetrics(
      makeTrade({ id: 'l1', trade_code: 'TRD-3', symbol: 'INFY', strategy_id: 'strat-1', trade_date: '2026-11-04' }),
      [
        makeTxn({
          id: 'l1-b',
          trade_id: 'l1',
          symbol: 'INFY',
          transaction_time: '2026-11-04T09:30:00+05:30',
          transaction_type: 'BUY',
          quantity: 10,
          execution_price: 1000,
        }),
        makeTxn({
          id: 'l1-s',
          trade_id: 'l1',
          symbol: 'INFY',
          transaction_time: '2026-11-05T14:00:00+05:30',
          transaction_type: 'SELL',
          quantity: 10,
          execution_price: 990,
        }),
      ],
    );

    const metrics = computePerformanceMetrics([closedWin, closedLoss, openTrade], 100000);
    expect(metrics.closedTrades).toBe(2);
    expect(metrics.winningTrades).toBe(1);
    expect(metrics.losingTrades).toBe(1);
    expect(metrics.winRatePct).toBe(50);
    expect(metrics.netRealizedPnl).toBe(100); // +200 - 100
    expect(metrics.profitFactor).toBe(2); // 200 / 100
    expect(metrics.maxDrawdownAmt).toBe(100);

    const stratBreakdown = groupPerformanceByStrategy([closedWin, closedLoss], strategies);
    expect(stratBreakdown[0].label).toBe('VCP Breakout');
    expect(stratBreakdown[0].netPnl).toBe(100);

    const fyBreakdown = groupPnlByPeriod([closedWin, closedLoss], 'FY', 4);
    expect(fyBreakdown[0].period).toBe('FY 2026-27');

    const curve = buildEquityCurve([closedWin, closedLoss], 100000);
    expect(curve).toHaveLength(2);
    expect(curve[1].cumulativePnl).toBe(100);

    const positions = computePositionsFromTrades([openTrade], new Map());
    expect(positions).toHaveLength(1);
    expect(positions[0].netQty).toBe(10);
    expect(positions[0].status).toBe('OPEN');
  });

  it('triggers non-blocking warnings when daily loss and open exposure exceed limits', () => {
    const riskSettings: RiskSettings = {
      id: 'rs-1',
      user_id: 'user-1',
      total_trading_capital: 100000,
      max_risk_per_trade_pct: 1,
      max_risk_per_trade_amt: 1000,
      max_daily_loss_amt: 2000,
      max_monthly_loss_amt: 5000,
      max_open_exposure_pct: 50,
      preferred_rr_ratio: 2,
      created_at: '',
      updated_at: '',
    };

    const refDate = new Date('2026-11-10T15:00:00+05:30');
    const lossTrade = computeTradeMetrics(
      makeTrade({ id: 't-loss', trade_code: 'TRD-9', trade_date: '2026-11-10' }),
      [
        makeTxn({ id: 'b', trade_id: 't-loss', transaction_time: '2026-11-10T09:30:00+05:30', transaction_type: 'BUY', quantity: 100, execution_price: 100 }),
        makeTxn({ id: 's', trade_id: 't-loss', transaction_time: '2026-11-10T14:00:00+05:30', transaction_type: 'SELL', quantity: 100, execution_price: 75 }),
      ],
    );

    const openHeavy = computeTradeMetrics(
      makeTrade({ id: 't-open', trade_code: 'TRD-10', risk_amount: 2500 }),
      [
        makeTxn({ id: 'bo', trade_id: 't-open', transaction_time: '2026-11-10T10:00:00+05:30', transaction_type: 'BUY', quantity: 600, execution_price: 100 }),
      ],
    );

    const summary = computeRiskUtilization([lossTrade, openHeavy], riskSettings, refDate);
    expect(summary.todayRealizedLoss).toBe(2500);
    expect(summary.capitalUtilizationPct).toBe(60);
    expect(summary.warnings.map((w) => w.code)).toContain('DAILY_LOSS_LIMIT');
    expect(summary.warnings.map((w) => w.code)).toContain('OPEN_EXPOSURE_LIMIT');
    expect(summary.warnings.map((w) => w.code)).toContain('PER_TRADE_RISK_LIMIT');
  });
});
