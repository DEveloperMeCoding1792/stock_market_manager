import { getIndianFinancialYear, toISTDateKey } from '../lib/formatters';
import type { TradingStrategy, TradingStyle } from '../types/domain';
import { d, toMoneyNumber } from './decimal';
import type { ComputedTrade } from './executions';

export interface PerformanceMetrics {
  totalTrades: number;
  closedTrades: number;
  openTrades: number;
  partialTrades: number;
  winningTrades: number;
  losingTrades: number;
  breakevenTrades: number;
  winRatePct: number;
  grossRealizedPnl: number;
  totalCharges: number;
  netRealizedPnl: number;
  totalUnrealizedPnl: number;
  averagePnl: number;
  averageWinner: number;
  averageLoser: number;
  profitFactor: number | null; // null when zero losing trades & positive profit (infinite)
  expectancy: number;
  averageRiskReward: number | null;
  largestWinner: number;
  largestLoser: number;
  maxDrawdownAmt: number;
  maxDrawdownPct: number;
  maxWinningStreak: number;
  maxLosingStreak: number;
  avgHoldingDurationHours: number | null;
}

export interface EquityCurvePoint {
  date: string;
  tradeCode: string;
  dailyNetPnl: number;
  cumulativePnl: number;
  equity: number;
  drawdownAmt: number;
}

export interface PeriodPnlRow {
  period: string;
  trades: number;
  wins: number;
  losses: number;
  winRatePct: number;
  grossPnl: number;
  charges: number;
  netPnl: number;
}

export interface CategoryBreakdownRow {
  key: string;
  label: string;
  trades: number;
  closedTrades: number;
  wins: number;
  losses: number;
  winRatePct: number;
  grossPnl: number;
  charges: number;
  netPnl: number;
  avgRiskReward: number | null;
}

/**
 * Computes institutional-grade trading performance metrics.
 * Rule: Win rate, Profit Factor, Expectancy, Streaks, Avg Winner/Loser ONLY consider
 * valid CLOSED trades (partial/open trades are excluded so metrics are never skewed).
 */
export function computePerformanceMetrics(
  computedTrades: ComputedTrade[],
  totalCapital = 0,
): PerformanceMetrics {
  const closed = computedTrades
    .filter((t) => t.derivedStatus === 'CLOSED' && !t.hasInvalidSequence)
    .sort((a, b) => {
      const aDate = a.lastExitAt ?? a.trade.exit_date ?? a.trade.trade_date;
      const bDate = b.lastExitAt ?? b.trade.exit_date ?? b.trade.trade_date;
      return aDate.localeCompare(bDate);
    });

  const openTrades = computedTrades.filter((t) => t.derivedStatus === 'OPEN').length;
  const partialTrades = computedTrades.filter((t) => t.derivedStatus === 'PARTIAL').length;

  let grossRealized = d(0);
  let totalCharges = d(0);
  let netRealized = d(0);
  let totalUnrealized = d(0);

  for (const ct of computedTrades) {
    grossRealized = grossRealized.plus(ct.grossRealizedPnl);
    totalCharges = totalCharges.plus(ct.totalCharges);
    netRealized = netRealized.plus(ct.netRealizedPnl);
    if (ct.openQty > 0 && ct.grossUnrealizedPnl !== null) {
      totalUnrealized = totalUnrealized.plus(ct.grossUnrealizedPnl);
    }
  }

  let winningTrades = 0;
  let losingTrades = 0;
  let breakevenTrades = 0;
  let grossProfitSum = d(0);
  let grossLossAbsSum = d(0);
  let largestWinner = 0;
  let largestLoser = 0;

  let curWinStreak = 0;
  let maxWinningStreak = 0;
  let curLossStreak = 0;
  let maxLosingStreak = 0;

  const rrValues: number[] = [];
  const holdingHours: number[] = [];

  let cumulative = d(0);
  let peakEquity = d(totalCapital);
  let maxDrawdownAmt = d(0);
  let maxDrawdownPct = d(0);

  for (const ct of closed) {
    const pnl = ct.netRealizedPnl;
    if (pnl > 0) {
      winningTrades += 1;
      grossProfitSum = grossProfitSum.plus(pnl);
      if (pnl > largestWinner) largestWinner = pnl;
      curWinStreak += 1;
      if (curWinStreak > maxWinningStreak) maxWinningStreak = curWinStreak;
      curLossStreak = 0;
    } else if (pnl < 0) {
      losingTrades += 1;
      grossLossAbsSum = grossLossAbsSum.plus(Math.abs(pnl));
      if (pnl < largestLoser) largestLoser = pnl;
      curLossStreak += 1;
      if (curLossStreak > maxLosingStreak) maxLosingStreak = curLossStreak;
      curWinStreak = 0;
    } else {
      breakevenTrades += 1;
      curWinStreak = 0;
      curLossStreak = 0;
    }

    if (ct.plannedRiskReward !== null) {
      rrValues.push(ct.plannedRiskReward);
    }
    if (ct.holdingDurationHours !== null) {
      holdingHours.push(ct.holdingDurationHours);
    }

    cumulative = cumulative.plus(pnl);
    const currentEquity = d(totalCapital).plus(cumulative);
    if (currentEquity.gt(peakEquity)) {
      peakEquity = currentEquity;
    }
    const dd = peakEquity.minus(currentEquity);
    if (dd.gt(maxDrawdownAmt)) {
      maxDrawdownAmt = dd;
      if (peakEquity.gt(0)) {
        maxDrawdownPct = dd.div(peakEquity).times(100);
      }
    }
  }

  const closedCount = closed.length;
  const closedNetSum = closed.reduce((acc, t) => acc.plus(t.netRealizedPnl), d(0));

  const winRatePct =
    closedCount > 0 ? toMoneyNumber(d(winningTrades).div(closedCount).times(100), 2) : 0;
  const lossRateRatio = closedCount > 0 ? d(losingTrades).div(closedCount) : d(0);
  const winRateRatio = closedCount > 0 ? d(winningTrades).div(closedCount) : d(0);

  const averagePnl = closedCount > 0 ? toMoneyNumber(closedNetSum.div(closedCount), 2) : 0;
  const averageWinner =
    winningTrades > 0 ? toMoneyNumber(grossProfitSum.div(winningTrades), 2) : 0;
  const averageLoser =
    losingTrades > 0 ? toMoneyNumber(grossLossAbsSum.negated().div(losingTrades), 2) : 0;

  let profitFactor: number | null = 0;
  if (grossLossAbsSum.gt(0)) {
    profitFactor = toMoneyNumber(grossProfitSum.div(grossLossAbsSum), 2);
  } else if (grossProfitSum.gt(0)) {
    profitFactor = null; // Infinite (zero losing trades)
  }

  const expectancyDec = winRateRatio
    .times(d(averageWinner))
    .minus(lossRateRatio.times(d(Math.abs(averageLoser))));

  const averageRiskReward =
    rrValues.length > 0
      ? toMoneyNumber(
          rrValues.reduce((s, v) => s + v, 0) / rrValues.length,
          2,
        )
      : null;

  const avgHoldingDurationHours =
    holdingHours.length > 0
      ? toMoneyNumber(
          holdingHours.reduce((s, v) => s + v, 0) / holdingHours.length,
          2,
        )
      : null;

  return {
    totalTrades: computedTrades.length,
    closedTrades: closedCount,
    openTrades,
    partialTrades,
    winningTrades,
    losingTrades,
    breakevenTrades,
    winRatePct,
    grossRealizedPnl: toMoneyNumber(grossRealized, 2),
    totalCharges: toMoneyNumber(totalCharges, 2),
    netRealizedPnl: toMoneyNumber(netRealized, 2),
    totalUnrealizedPnl: toMoneyNumber(totalUnrealized, 2),
    averagePnl,
    averageWinner,
    averageLoser,
    profitFactor,
    expectancy: toMoneyNumber(expectancyDec, 2),
    averageRiskReward,
    largestWinner: toMoneyNumber(largestWinner, 2),
    largestLoser: toMoneyNumber(largestLoser, 2),
    maxDrawdownAmt: toMoneyNumber(maxDrawdownAmt, 2),
    maxDrawdownPct: toMoneyNumber(maxDrawdownPct, 2),
    maxWinningStreak,
    maxLosingStreak,
    avgHoldingDurationHours,
  };
}

export function buildEquityCurve(
  computedTrades: ComputedTrade[],
  initialCapital = 0,
): EquityCurvePoint[] {
  const realizedTrades = computedTrades
    .filter((t) => t.totalExitQty > 0 && !t.hasInvalidSequence)
    .sort((a, b) => {
      const aDate = a.lastExitAt ?? a.trade.exit_date ?? a.trade.trade_date;
      const bDate = b.lastExitAt ?? b.trade.exit_date ?? b.trade.trade_date;
      return aDate.localeCompare(bDate);
    });

  let cumulative = d(0);
  let peak = d(initialCapital);

  return realizedTrades.map((ct) => {
    cumulative = cumulative.plus(ct.netRealizedPnl);
    const equity = d(initialCapital).plus(cumulative);
    if (equity.gt(peak)) peak = equity;
    const dd = peak.minus(equity);
    const dateKey = ct.lastExitAt ? toISTDateKey(ct.lastExitAt) : ct.trade.trade_date;

    return {
      date: dateKey,
      tradeCode: ct.trade.trade_code,
      dailyNetPnl: ct.netRealizedPnl,
      cumulativePnl: toMoneyNumber(cumulative, 2),
      equity: toMoneyNumber(equity, 2),
      drawdownAmt: toMoneyNumber(dd, 2),
    };
  });
}

export function groupPnlByPeriod(
  computedTrades: ComputedTrade[],
  granularity: 'DAILY' | 'WEEKDAY' | 'MONTHLY' | 'QUARTERLY' | 'FY',
  fyStartMonth = 4,
): PeriodPnlRow[] {
  const map = new Map<string, ComputedTrade[]>();
  const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  for (const ct of computedTrades) {
    if (ct.totalExitQty === 0 && ct.derivedStatus === 'OPEN') continue;
    const dateStr = ct.lastExitAt ? toISTDateKey(ct.lastExitAt) : ct.trade.trade_date;
    const [yr, mo, dy] = dateStr.split('-').map(Number);

    let key = dateStr;
    if (granularity === 'WEEKDAY') {
      const dt = new Date(Date.UTC(yr, mo - 1, dy));
      key = weekdayNames[dt.getUTCDay()];
    } else if (granularity === 'MONTHLY') {
      key = dateStr.slice(0, 7); // YYYY-MM
    } else if (granularity === 'QUARTERLY') {
      const q = Math.floor((mo - 1) / 3) + 1;
      key = `${yr}-Q${q}`;
    } else if (granularity === 'FY') {
      key = getIndianFinancialYear(dateStr, fyStartMonth);
    }

    const list = map.get(key) ?? [];
    list.push(ct);
    map.set(key, list);
  }

  const rows: PeriodPnlRow[] = [];
  for (const [period, list] of map.entries()) {
    const closed = list.filter((t) => t.derivedStatus === 'CLOSED');
    const wins = closed.filter((t) => t.netRealizedPnl > 0).length;
    const losses = closed.filter((t) => t.netRealizedPnl < 0).length;
    const gross = list.reduce((s, t) => s.plus(t.grossRealizedPnl), d(0));
    const charges = list.reduce((s, t) => s.plus(t.allocatedClosedCharges), d(0));
    const net = list.reduce((s, t) => s.plus(t.netRealizedPnl), d(0));

    rows.push({
      period,
      trades: list.length,
      wins,
      losses,
      winRatePct:
        closed.length > 0 ? toMoneyNumber(d(wins).div(closed.length).times(100), 2) : 0,
      grossPnl: toMoneyNumber(gross, 2),
      charges: toMoneyNumber(charges, 2),
      netPnl: toMoneyNumber(net, 2),
    });
  }

  if (granularity === 'WEEKDAY') {
    const order = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    return rows.sort((a, b) => order.indexOf(a.period) - order.indexOf(b.period));
  }

  return rows.sort((a, b) => a.period.localeCompare(b.period));
}

export function groupPerformanceByStrategy(
  computedTrades: ComputedTrade[],
  strategies: TradingStrategy[],
): CategoryBreakdownRow[] {
  const stratMap = new Map(strategies.map((s) => [s.id, s.name]));
  return groupByCategory(computedTrades, (ct) => {
    const id = ct.trade.strategy_id ?? 'UNASSIGNED';
    const label = ct.trade.strategy_id
      ? (stratMap.get(ct.trade.strategy_id) ?? 'Unknown Strategy')
      : 'Unassigned';
    return { key: id, label };
  });
}

export function groupPerformanceBySymbol(
  computedTrades: ComputedTrade[],
): CategoryBreakdownRow[] {
  return groupByCategory(computedTrades, (ct) => ({
    key: `${ct.trade.exchange}:${ct.trade.symbol}`,
    label: `${ct.trade.symbol} (${ct.trade.exchange})`,
  }));
}

export function groupPerformanceByStyle(
  computedTrades: ComputedTrade[],
): CategoryBreakdownRow[] {
  const labels: Record<TradingStyle, string> = {
    INTRADAY: 'Intraday',
    SWING: 'Swing',
    POSITIONAL: 'Positional',
  };
  return groupByCategory(computedTrades, (ct) => ({
    key: ct.trade.trading_style,
    label: labels[ct.trade.trading_style],
  }));
}

function groupByCategory(
  computedTrades: ComputedTrade[],
  selector: (ct: ComputedTrade) => { key: string; label: string },
): CategoryBreakdownRow[] {
  const groups = new Map<string, { label: string; items: ComputedTrade[] }>();

  for (const ct of computedTrades) {
    const { key, label } = selector(ct);
    const existing = groups.get(key) ?? { label, items: [] };
    existing.items.push(ct);
    groups.set(key, existing);
  }

  const rows: CategoryBreakdownRow[] = [];
  for (const [key, { label, items }] of groups.entries()) {
    const closed = items.filter((t) => t.derivedStatus === 'CLOSED');
    const wins = closed.filter((t) => t.netRealizedPnl > 0).length;
    const losses = closed.filter((t) => t.netRealizedPnl < 0).length;
    const gross = items.reduce((s, t) => s.plus(t.grossRealizedPnl), d(0));
    const charges = items.reduce((s, t) => s.plus(t.allocatedClosedCharges), d(0));
    const net = items.reduce((s, t) => s.plus(t.netRealizedPnl), d(0));
    const rrList = items
      .map((t) => t.plannedRiskReward)
      .filter((v): v is number => v !== null);

    rows.push({
      key,
      label,
      trades: items.length,
      closedTrades: closed.length,
      wins,
      losses,
      winRatePct:
        closed.length > 0 ? toMoneyNumber(d(wins).div(closed.length).times(100), 2) : 0,
      grossPnl: toMoneyNumber(gross, 2),
      charges: toMoneyNumber(charges, 2),
      netPnl: toMoneyNumber(net, 2),
      avgRiskReward:
        rrList.length > 0
          ? toMoneyNumber(rrList.reduce((a, b) => a + b, 0) / rrList.length, 2)
          : null,
    });
  }

  return rows.sort((a, b) => b.netPnl - a.netPnl);
}
