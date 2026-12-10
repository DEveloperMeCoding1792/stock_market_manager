import { toISTDateKey } from '../lib/formatters';
import type { RiskSettings } from '../types/domain';
import { d, toMoneyNumber } from './decimal';
import type { ComputedTrade } from './executions';

export interface RiskWarning {
  code:
    | 'DAILY_LOSS_LIMIT'
    | 'MONTHLY_LOSS_LIMIT'
    | 'OPEN_EXPOSURE_LIMIT'
    | 'PER_TRADE_RISK_LIMIT';
  severity: 'warning' | 'danger';
  message: string;
}

export interface RiskUtilizationSummary {
  totalCapital: number;
  plannedOpenRisk: number;
  openExposureAmount: number;
  capitalUtilizationPct: number;
  todayRealizedLoss: number;
  dailyLossUtilizationPct: number;
  monthRealizedLoss: number;
  monthlyLossUtilizationPct: number;
  maxRiskPerTradeLimit: number;
  exceededTradeCodes: string[];
  warnings: RiskWarning[];
}

export function computeRiskUtilization(
  computedTrades: ComputedTrade[],
  settings: RiskSettings | null,
  referenceDate: Date = new Date(),
): RiskUtilizationSummary {
  const totalCapital = settings?.total_trading_capital ?? 500000;
  const maxDailyLoss = settings?.max_daily_loss_amt ?? 5000;
  const maxMonthlyLoss = settings?.max_monthly_loss_amt ?? 25000;
  const maxExposurePct = settings?.max_open_exposure_pct ?? 80;
  const maxRiskPerTradeLimit =
    settings?.max_risk_per_trade_amt && settings.max_risk_per_trade_amt > 0
      ? settings.max_risk_per_trade_amt
      : toMoneyNumber(
          d(totalCapital).times(d(settings?.max_risk_per_trade_pct ?? 1).div(100)),
          2,
        );

  const todayKey = toISTDateKey(referenceDate);
  const monthKey = todayKey.slice(0, 7);

  let openExposure = d(0);
  let plannedOpenRisk = d(0);
  let todayNet = d(0);
  let monthNet = d(0);
  const exceededTradeCodes: string[] = [];

  for (const ct of computedTrades) {
    if (ct.openQty > 0) {
      openExposure = openExposure.plus(ct.remainingCostBasis);

      let tradePlannedRisk = d(ct.trade.risk_amount ?? 0);
      if (tradePlannedRisk.lte(0) && ct.trade.stop_loss !== null && ct.avgEntryPrice > 0) {
        const slDiff =
          ct.trade.direction === 'LONG'
            ? d(ct.avgEntryPrice).minus(ct.trade.stop_loss)
            : d(ct.trade.stop_loss).minus(ct.avgEntryPrice);
        if (slDiff.gt(0)) {
          tradePlannedRisk = slDiff.times(ct.openQty);
        }
      }
      plannedOpenRisk = plannedOpenRisk.plus(tradePlannedRisk);

      if (maxRiskPerTradeLimit > 0 && tradePlannedRisk.gt(maxRiskPerTradeLimit)) {
        exceededTradeCodes.push(ct.trade.trade_code);
      }
    }

    if (ct.totalExitQty > 0) {
      const exitDateKey = ct.lastExitAt ? toISTDateKey(ct.lastExitAt) : ct.trade.trade_date;
      if (exitDateKey === todayKey) {
        todayNet = todayNet.plus(ct.netRealizedPnl);
      }
      if (exitDateKey.startsWith(monthKey)) {
        monthNet = monthNet.plus(ct.netRealizedPnl);
      }
    }
  }

  const todayRealizedLoss = todayNet.lt(0) ? toMoneyNumber(todayNet.abs(), 2) : 0;
  const monthRealizedLoss = monthNet.lt(0) ? toMoneyNumber(monthNet.abs(), 2) : 0;
  const openExposureAmount = toMoneyNumber(openExposure, 2);

  const capitalUtilizationPct =
    totalCapital > 0 ? toMoneyNumber(openExposure.div(totalCapital).times(100), 2) : 0;
  const dailyLossUtilizationPct =
    maxDailyLoss > 0
      ? toMoneyNumber(d(todayRealizedLoss).div(maxDailyLoss).times(100), 2)
      : 0;
  const monthlyLossUtilizationPct =
    maxMonthlyLoss > 0
      ? toMoneyNumber(d(monthRealizedLoss).div(maxMonthlyLoss).times(100), 2)
      : 0;

  const warnings: RiskWarning[] = [];

  if (maxDailyLoss > 0 && todayRealizedLoss >= maxDailyLoss) {
    warnings.push({
      code: 'DAILY_LOSS_LIMIT',
      severity: 'danger',
      message: `Daily realized loss (₹${todayRealizedLoss.toLocaleString('en-IN')}) has reached/exceeded your configured daily loss limit (₹${maxDailyLoss.toLocaleString('en-IN')}).`,
    });
  }
  if (maxMonthlyLoss > 0 && monthRealizedLoss >= maxMonthlyLoss) {
    warnings.push({
      code: 'MONTHLY_LOSS_LIMIT',
      severity: 'danger',
      message: `Monthly realized loss (₹${monthRealizedLoss.toLocaleString('en-IN')}) has reached/exceeded your monthly limit (₹${maxMonthlyLoss.toLocaleString('en-IN')}).`,
    });
  }
  if (maxExposurePct > 0 && capitalUtilizationPct > maxExposurePct) {
    warnings.push({
      code: 'OPEN_EXPOSURE_LIMIT',
      severity: 'warning',
      message: `Open capital utilization (${capitalUtilizationPct}%) exceeds your max open exposure limit (${maxExposurePct}%).`,
    });
  }
  if (exceededTradeCodes.length > 0) {
    warnings.push({
      code: 'PER_TRADE_RISK_LIMIT',
      severity: 'warning',
      message: `Planned risk on open trade(s) ${exceededTradeCodes.join(', ')} exceeds per-trade risk limit of ₹${maxRiskPerTradeLimit.toLocaleString('en-IN')}.`,
    });
  }

  return {
    totalCapital,
    plannedOpenRisk: toMoneyNumber(plannedOpenRisk, 2),
    openExposureAmount,
    capitalUtilizationPct,
    todayRealizedLoss,
    dailyLossUtilizationPct,
    monthRealizedLoss,
    monthlyLossUtilizationPct,
    maxRiskPerTradeLimit,
    exceededTradeCodes,
    warnings,
  };
}
