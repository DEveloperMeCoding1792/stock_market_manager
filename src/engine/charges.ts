import { DEFAULT_INDIA_CHARGE_RATES } from '../constants/market';
import type { Broker, Exchange, TradingStyle, TransactionType } from '../types/domain';
import { d, toMoneyNumber } from './decimal';

export interface ChargeCalculationInput {
  broker?: Broker | null;
  exchange: Exchange;
  tradingStyle: TradingStyle;
  transactionType: TransactionType;
  quantity: number;
  executionPrice: number;
  includeDpChargeOnDeliverySell?: boolean;
}

export interface ChargeBreakdown {
  turnover: number;
  brokerage: number;
  stt: number;
  exchange_charges: number;
  sebi_charges: number;
  stamp_duty: number;
  gst: number;
  other_charges: number;
  total_charges: number;
  effectiveFrom: string;
}

/**
 * Computes estimated Indian equity statutory and broker charges using exact decimal math.
 * Assumptions:
 * - Intraday STT applies to SELL legs only.
 * - Delivery (SWING/POSITIONAL) STT applies to both BUY and SELL legs.
 * - Stamp Duty applies to BUY legs only.
 * - GST applies to (Brokerage + Exchange Txn Charges + SEBI Charges).
 */
export function calculateExecutionCharges(input: ChargeCalculationInput): ChargeBreakdown {
  const qty = d(input.quantity);
  const price = d(input.executionPrice);
  const turnover = qty.times(price);

  if (qty.lte(0) || price.lte(0)) {
    return {
      turnover: 0,
      brokerage: 0,
      stt: 0,
      exchange_charges: 0,
      sebi_charges: 0,
      stamp_duty: 0,
      gst: 0,
      other_charges: 0,
      total_charges: 0,
      effectiveFrom:
        input.broker?.charge_rates_effective_from ?? DEFAULT_INDIA_CHARGE_RATES.effectiveFrom,
    };
  }

  const rates = input.broker ?? DEFAULT_INDIA_CHARGE_RATES;
  const isIntraday = input.tradingStyle === 'INTRADAY';

  // 1. Brokerage
  let brokerageDec = d(0);
  if (rates.brokerage_type === 'FLAT') {
    brokerageDec = d(rates.brokerage_value);
    if (rates.brokerage_max !== null && rates.brokerage_max !== undefined && rates.brokerage_max > 0) {
      brokerageDec = brokerageDec.lte(rates.brokerage_max) ? brokerageDec : d(rates.brokerage_max);
    }
  } else if (rates.brokerage_type === 'PERCENTAGE') {
    brokerageDec = turnover.times(d(rates.brokerage_value).div(100));
    if (rates.brokerage_max !== null && rates.brokerage_max !== undefined && rates.brokerage_max > 0) {
      brokerageDec = brokerageDec.lte(rates.brokerage_max) ? brokerageDec : d(rates.brokerage_max);
    }
  }

  // 2. STT
  let sttDec = d(0);
  if (isIntraday) {
    if (input.transactionType === 'SELL') {
      sttDec = turnover.times(d(rates.stt_intraday_sell_pct).div(100));
    }
  } else {
    sttDec = turnover.times(d(rates.stt_delivery_pct).div(100));
  }

  // 3. Exchange Transaction Charges
  const exchPct =
    input.exchange === 'NSE' ? rates.exchange_txn_nse_pct : rates.exchange_txn_bse_pct;
  const exchangeDec = turnover.times(d(exchPct).div(100));

  // 4. SEBI Turnover Charges
  const sebiDec = turnover.times(d(rates.sebi_charges_pct).div(100));

  // 5. Stamp Duty (BUY side only)
  let stampDec = d(0);
  if (input.transactionType === 'BUY') {
    const stampPct = isIntraday ? rates.stamp_duty_intraday_pct : rates.stamp_duty_delivery_pct;
    stampDec = turnover.times(d(stampPct).div(100));
  }

  // 6. GST on (Brokerage + Exchange Txn + SEBI)
  const taxableBase = brokerageDec.plus(exchangeDec).plus(sebiDec);
  const gstDec = taxableBase.times(d(rates.gst_pct).div(100));

  // 7. DP Charges (optional on delivery sell)
  let otherDec = d(0);
  if (
    !isIntraday &&
    input.transactionType === 'SELL' &&
    input.includeDpChargeOnDeliverySell &&
    rates.dp_charge_per_sell > 0
  ) {
    otherDec = d(rates.dp_charge_per_sell);
  }

  const brokerage = toMoneyNumber(brokerageDec, 2);
  const stt = toMoneyNumber(sttDec, 2);
  const exchange_charges = toMoneyNumber(exchangeDec, 2);
  const sebi_charges = toMoneyNumber(sebiDec, 2);
  const stamp_duty = toMoneyNumber(stampDec, 2);
  const gst = toMoneyNumber(gstDec, 2);
  const other_charges = toMoneyNumber(otherDec, 2);

  const total_charges = toMoneyNumber(
    d(brokerage)
      .plus(stt)
      .plus(exchange_charges)
      .plus(sebi_charges)
      .plus(stamp_duty)
      .plus(gst)
      .plus(other_charges),
    2,
  );

  return {
    turnover: toMoneyNumber(turnover, 2),
    brokerage,
    stt,
    exchange_charges,
    sebi_charges,
    stamp_duty,
    gst,
    other_charges,
    total_charges,
    effectiveFrom:
      input.broker?.charge_rates_effective_from ?? DEFAULT_INDIA_CHARGE_RATES.effectiveFrom,
  };
}
