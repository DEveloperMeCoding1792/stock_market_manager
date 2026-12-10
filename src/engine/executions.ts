import type {
  StockPrice,
  Trade,
  TradeStatus,
  TradeTransaction,
} from '../types/domain';
import { d, toMoneyNumber } from './decimal';

export interface PartialExitBreakdown {
  transactionId: string;
  transactionTime: string;
  quantity: number;
  executionPrice: number;
  costBasisPerShare: number;
  allocatedCost: number;
  exitProceeds: number;
  grossPnl: number;
  allocatedCharges: number;
  netPnl: number;
  remainingQtyAfter: number;
  remainingCostBasisAfter: number;
}

export interface ComputedTrade {
  trade: Trade;
  transactions: TradeTransaction[];
  derivedStatus: TradeStatus;
  totalEntryQty: number;
  totalExitQty: number;
  openQty: number;
  avgEntryPrice: number;
  avgExitPrice: number | null;
  totalEntryValue: number;
  totalExitValue: number;
  remainingCostBasis: number;
  grossRealizedPnl: number;
  totalCharges: number;
  allocatedClosedCharges: number;
  remainingEntryCharges: number;
  netRealizedPnl: number;
  currentMarketPrice: number | null;
  priceUpdatedAt: string | null;
  currentValuation: number | null;
  grossUnrealizedPnl: number | null;
  netUnrealizedPnl: number | null;
  partialExits: PartialExitBreakdown[];
  plannedRiskReward: number | null;
  realizedRMultiple: number | null;
  holdingDurationHours: number | null;
  firstExecutionAt: string | null;
  lastExitAt: string | null;
  hasInvalidSequence: boolean;
  sequenceWarnings: string[];
}

export interface ComputedPosition {
  symbol: string;
  exchange: Trade['exchange'];
  stockName: string;
  direction: Trade['direction'] | 'MIXED';
  totalBoughtQty: number;
  totalSoldQty: number;
  netQty: number;
  avgBuyPrice: number;
  avgSellPrice: number | null;
  remainingCostBasis: number;
  currentMarketPrice: number | null;
  priceUpdatedAt: string | null;
  currentMarketValue: number | null;
  grossRealizedPnl: number;
  totalCharges: number;
  netRealizedPnl: number;
  unrealizedPnl: number | null;
  status: 'OPEN' | 'CLOSED';
  tradeCount: number;
  hasInvalidSequence: boolean;
}

/**
 * Computes exact weighted-average cost basis, partial exit P&L, charges allocation,
 * and unrealized valuation for a single logical trade and its chronological executions.
 */
export function computeTradeMetrics(
  trade: Trade,
  rawTransactions: TradeTransaction[],
  stockPrice?: StockPrice | null,
): ComputedTrade {
  const transactions = [...rawTransactions].sort((a, b) => {
    const timeDiff =
      new Date(a.transaction_time).getTime() - new Date(b.transaction_time).getTime();
    if (timeDiff !== 0) return timeDiff;
    return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
  });

  const isLong = trade.direction === 'LONG';
  const openType = isLong ? 'BUY' : 'SELL';

  const sequenceWarnings: string[] = [];
  let hasInvalidSequence = false;

  if (!isLong && trade.trading_style !== 'INTRADAY') {
    sequenceWarnings.push(
      'Short equity selling in India is restricted to Intraday (MIS); verify trading style.',
    );
  }

  let openQty = d(0);
  let openPoolValue = d(0); // Cost basis for LONG; Short proceeds basis for SHORT
  let openEntryCharges = d(0);

  let totalEntryQty = d(0);
  let totalExitQty = d(0);
  let totalEntryValue = d(0);
  let totalExitValue = d(0);
  let totalChargesAll = d(0);
  let allocatedClosedCharges = d(0);
  let grossRealizedPnl = d(0);

  // Weighted average across ALL entry executions for display summary
  const partialExits: PartialExitBreakdown[] = [];
  let firstExecutionAt: string | null = null;
  let lastExitAt: string | null = null;

  for (const txn of transactions) {
    if (!firstExecutionAt) {
      firstExecutionAt = txn.transaction_time;
    }

    const qty = d(txn.quantity);
    const price = d(txn.execution_price);
    const txnValue = qty.times(price);
    const txnCharges = d(txn.total_charges);
    totalChargesAll = totalChargesAll.plus(txnCharges);

    if (txn.transaction_type === openType) {
      openQty = openQty.plus(qty);
      openPoolValue = openPoolValue.plus(txnValue);
      openEntryCharges = openEntryCharges.plus(txnCharges);

      totalEntryQty = totalEntryQty.plus(qty);
      totalEntryValue = totalEntryValue.plus(txnValue);
    } else {
      // Closing execution (SELL for LONG, BUY for SHORT)
      if (qty.gt(openQty)) {
        hasInvalidSequence = true;
        sequenceWarnings.push(
          `Invalid execution sequence on ${txn.transaction_time}: ${txn.transaction_type} qty ${qty.toNumber()} exceeds open qty ${openQty.toNumber()}.`,
        );
        // Do not produce fabricated realized P&L beyond available open qty
        continue;
      }

      const avgBasisPerShare = openPoolValue.div(openQty);
      const allocatedPoolBasis = avgBasisPerShare.times(qty);
      const allocatedEntryChg = openEntryCharges.div(openQty).times(qty);

      const exitGross = isLong
        ? txnValue.minus(allocatedPoolBasis)
        : allocatedPoolBasis.minus(txnValue);

      const exitTotalCharges = allocatedEntryChg.plus(txnCharges);
      const exitNet = exitGross.minus(exitTotalCharges);

      grossRealizedPnl = grossRealizedPnl.plus(exitGross);
      allocatedClosedCharges = allocatedClosedCharges.plus(exitTotalCharges);
      totalExitQty = totalExitQty.plus(qty);
      totalExitValue = totalExitValue.plus(txnValue);

      openQty = openQty.minus(qty);
      openPoolValue = openPoolValue.minus(allocatedPoolBasis);
      openEntryCharges = openEntryCharges.minus(allocatedEntryChg);
      lastExitAt = txn.transaction_time;

      partialExits.push({
        transactionId: txn.id,
        transactionTime: txn.transaction_time,
        quantity: qty.toNumber(),
        executionPrice: toMoneyNumber(price, 4),
        costBasisPerShare: toMoneyNumber(avgBasisPerShare, 4),
        allocatedCost: toMoneyNumber(allocatedPoolBasis, 2),
        exitProceeds: toMoneyNumber(txnValue, 2),
        grossPnl: toMoneyNumber(exitGross, 2),
        allocatedCharges: toMoneyNumber(exitTotalCharges, 2),
        netPnl: toMoneyNumber(exitNet, 2),
        remainingQtyAfter: openQty.toNumber(),
        remainingCostBasisAfter: toMoneyNumber(openPoolValue, 2),
      });
    }
  }

  let derivedStatus: TradeStatus = 'OPEN';
  if (totalEntryQty.gt(0) && openQty.eq(0) && totalExitQty.gt(0) && !hasInvalidSequence) {
    derivedStatus = 'CLOSED';
  } else if (totalExitQty.gt(0) && openQty.gt(0)) {
    derivedStatus = 'PARTIAL';
  } else if (transactions.length === 0) {
    derivedStatus = trade.status;
  }

  const avgEntryPriceDec = totalEntryQty.gt(0) ? totalEntryValue.div(totalEntryQty) : d(0);
  const avgExitPriceDec = totalExitQty.gt(0) ? totalExitValue.div(totalExitQty) : null;

  const netRealizedPnlDec = grossRealizedPnl.minus(allocatedClosedCharges);

  // Unrealized P&L for remaining open quantity
  const currentMarketPrice = stockPrice ? stockPrice.current_price : null;
  const priceUpdatedAt = stockPrice ? stockPrice.price_updated_at : null;

  let currentValuation: number | null = null;
  let grossUnrealizedPnl: number | null = null;
  let netUnrealizedPnl: number | null = null;

  if (openQty.gt(0) && currentMarketPrice !== null) {
    const valuationDec = d(currentMarketPrice).times(openQty);
    const grossUnrDec = isLong
      ? valuationDec.minus(openPoolValue)
      : openPoolValue.minus(valuationDec);
    const netUnrDec = grossUnrDec.minus(openEntryCharges);

    currentValuation = toMoneyNumber(valuationDec, 2);
    grossUnrealizedPnl = toMoneyNumber(grossUnrDec, 2);
    netUnrealizedPnl = toMoneyNumber(netUnrDec, 2);
  }

  // Planned Risk / Reward
  let plannedRiskReward: number | null = null;
  if (
    trade.stop_loss !== null &&
    trade.target_price !== null &&
    avgEntryPriceDec.gt(0)
  ) {
    const entry = avgEntryPriceDec;
    const riskPerShare = isLong
      ? entry.minus(d(trade.stop_loss))
      : d(trade.stop_loss).minus(entry);
    const rewardPerShare = isLong
      ? d(trade.target_price).minus(entry)
      : entry.minus(d(trade.target_price));

    if (riskPerShare.gt(0) && rewardPerShare.gt(0)) {
      plannedRiskReward = toMoneyNumber(rewardPerShare.div(riskPerShare), 2);
    }
  }

  // Realized R-Multiple
  let realizedRMultiple: number | null = null;
  if (derivedStatus === 'CLOSED') {
    let initialRisk = d(trade.risk_amount ?? 0);
    if (initialRisk.lte(0) && trade.stop_loss !== null && avgEntryPriceDec.gt(0)) {
      const slDiff = isLong
        ? avgEntryPriceDec.minus(d(trade.stop_loss))
        : d(trade.stop_loss).minus(avgEntryPriceDec);
      if (slDiff.gt(0)) {
        initialRisk = slDiff.times(totalEntryQty);
      }
    }
    if (initialRisk.gt(0)) {
      realizedRMultiple = toMoneyNumber(netRealizedPnlDec.div(initialRisk), 2);
    }
  }

  // Holding duration in hours
  let holdingDurationHours: number | null = null;
  const startIso = firstExecutionAt ?? trade.entry_date;
  const endIso = derivedStatus === 'CLOSED' ? (lastExitAt ?? trade.exit_date) : null;
  if (startIso && endIso) {
    const diffMs = new Date(endIso).getTime() - new Date(startIso).getTime();
    if (diffMs >= 0) {
      holdingDurationHours = toMoneyNumber(d(diffMs).div(1000 * 60 * 60), 2);
    }
  }

  return {
    trade,
    transactions,
    derivedStatus,
    totalEntryQty: totalEntryQty.toNumber(),
    totalExitQty: totalExitQty.toNumber(),
    openQty: openQty.toNumber(),
    avgEntryPrice: toMoneyNumber(avgEntryPriceDec, 4),
    avgExitPrice: avgExitPriceDec ? toMoneyNumber(avgExitPriceDec, 4) : null,
    totalEntryValue: toMoneyNumber(totalEntryValue, 2),
    totalExitValue: toMoneyNumber(totalExitValue, 2),
    remainingCostBasis: toMoneyNumber(openPoolValue, 2),
    grossRealizedPnl: toMoneyNumber(grossRealizedPnl, 2),
    totalCharges: toMoneyNumber(totalChargesAll, 2),
    allocatedClosedCharges: toMoneyNumber(allocatedClosedCharges, 2),
    remainingEntryCharges: toMoneyNumber(openEntryCharges, 2),
    netRealizedPnl: toMoneyNumber(netRealizedPnlDec, 2),
    currentMarketPrice,
    priceUpdatedAt,
    currentValuation,
    grossUnrealizedPnl,
    netUnrealizedPnl,
    partialExits,
    plannedRiskReward,
    realizedRMultiple,
    holdingDurationHours,
    firstExecutionAt,
    lastExitAt,
    hasInvalidSequence,
    sequenceWarnings,
  };
}

/**
 * Aggregates ComputedTrade list into symbol-exchange level open & closed positions.
 */
export function computePositionsFromTrades(
  computedTrades: ComputedTrade[],
  priceMap: Map<string, StockPrice>,
): ComputedPosition[] {
  const groups = new Map<string, ComputedTrade[]>();

  for (const ct of computedTrades) {
    const key = `${ct.trade.exchange}:${ct.trade.symbol.toUpperCase()}`;
    const list = groups.get(key) ?? [];
    list.push(ct);
    groups.set(key, list);
  }

  const positions: ComputedPosition[] = [];

  for (const [key, group] of groups.entries()) {
    const first = group[0];
    const symbol = first.trade.symbol.toUpperCase();
    const exchange = first.trade.exchange;
    const stockPrice = priceMap.get(key) ?? null;

    let boughtQty = d(0);
    let soldQty = d(0);
    let buyValue = d(0);
    let sellValue = d(0);
    let netOpenSignedQty = d(0);
    let remainingCost = d(0);
    let grossRealized = d(0);
    let totalCharges = d(0);
    let netRealized = d(0);
    let unrealizedSum = d(0);
    let hasAllUnrealizedPrices = true;
    let hasInvalid = false;

    const directions = new Set(group.map((g) => g.trade.direction));

    for (const ct of group) {
      if (ct.hasInvalidSequence) hasInvalid = true;
      grossRealized = grossRealized.plus(d(ct.grossRealizedPnl));
      totalCharges = totalCharges.plus(d(ct.totalCharges));
      netRealized = netRealized.plus(d(ct.netRealizedPnl));
      remainingCost = remainingCost.plus(d(ct.remainingCostBasis));

      for (const tx of ct.transactions) {
        if (tx.transaction_type === 'BUY') {
          boughtQty = boughtQty.plus(tx.quantity);
          buyValue = buyValue.plus(d(tx.quantity).times(tx.execution_price));
          netOpenSignedQty = netOpenSignedQty.plus(tx.quantity);
        } else {
          soldQty = soldQty.plus(tx.quantity);
          sellValue = sellValue.plus(d(tx.quantity).times(tx.execution_price));
          netOpenSignedQty = netOpenSignedQty.minus(tx.quantity);
        }
      }

      if (ct.openQty > 0) {
        if (ct.grossUnrealizedPnl !== null) {
          unrealizedSum = unrealizedSum.plus(ct.grossUnrealizedPnl);
        } else {
          hasAllUnrealizedPrices = false;
        }
      }
    }

    const avgBuyPrice = boughtQty.gt(0) ? toMoneyNumber(buyValue.div(boughtQty), 4) : 0;
    const avgSellPrice = soldQty.gt(0) ? toMoneyNumber(sellValue.div(soldQty), 4) : null;
    const absOpenQty = netOpenSignedQty.abs();
    const currentMarketPrice = stockPrice ? stockPrice.current_price : null;
    const currentMarketValue =
      absOpenQty.gt(0) && currentMarketPrice !== null
        ? toMoneyNumber(absOpenQty.times(currentMarketPrice), 2)
        : null;

    const status: 'OPEN' | 'CLOSED' = absOpenQty.gt(0) ? 'OPEN' : 'CLOSED';

    positions.push({
      symbol,
      exchange,
      stockName: first.trade.stock_name,
      direction: directions.size === 1 ? first.trade.direction : 'MIXED',
      totalBoughtQty: boughtQty.toNumber(),
      totalSoldQty: soldQty.toNumber(),
      netQty: netOpenSignedQty.toNumber(),
      avgBuyPrice,
      avgSellPrice,
      remainingCostBasis: toMoneyNumber(remainingCost, 2),
      currentMarketPrice,
      priceUpdatedAt: stockPrice ? stockPrice.price_updated_at : null,
      currentMarketValue,
      grossRealizedPnl: toMoneyNumber(grossRealized, 2),
      totalCharges: toMoneyNumber(totalCharges, 2),
      netRealizedPnl: toMoneyNumber(netRealized, 2),
      unrealizedPnl:
        status === 'OPEN'
          ? hasAllUnrealizedPrices
            ? toMoneyNumber(unrealizedSum, 2)
            : null
          : 0,
      status,
      tradeCount: group.length,
      hasInvalidSequence: hasInvalid,
    });
  }

  return positions.sort((a, b) => {
    if (a.status !== b.status) return a.status === 'OPEN' ? -1 : 1;
    return a.symbol.localeCompare(b.symbol);
  });
}
