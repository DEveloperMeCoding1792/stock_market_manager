import ExcelJS from 'exceljs';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import Papa from 'papaparse';
import type { ComputedTrade } from '../engine/executions';
import {
  computePerformanceMetrics,
  groupPerformanceByStrategy,
  groupPerformanceByStyle,
  groupPerformanceBySymbol,
  groupPnlByPeriod,
} from '../engine/metrics';
import { formatDateIST, formatINR, toISTDateKey } from '../lib/formatters';
import type { DailyJournalEntry, TradingStrategy } from '../types/domain';

export type ReportType =
  | 'DAILY'
  | 'WEEKLY'
  | 'MONTHLY'
  | 'QUARTERLY'
  | 'FINANCIAL_YEAR'
  | 'COMPLETE_HISTORY'
  | 'STOCK_WISE'
  | 'STRATEGY_WISE'
  | 'STYLE_WISE'
  | 'CHARGES'
  | 'PNL'
  | 'PSYCHOLOGY';

export type ExportFormat = 'CSV' | 'XLSX' | 'PDF';

export const REPORT_DEFINITIONS: { type: ReportType; title: string; description: string }[] = [
  { type: 'DAILY', title: 'Daily Trading Report', description: 'Day-by-day realized P&L, win rate, and charges.' },
  { type: 'WEEKLY', title: 'Weekly Trading Report', description: 'Week-over-week trading performance summary.' },
  { type: 'MONTHLY', title: 'Monthly Trading Report', description: 'Month-by-month realized P&L and win rate.' },
  { type: 'QUARTERLY', title: 'Quarterly Trading Report', description: 'Quarter-wise equity performance breakdown.' },
  { type: 'FINANCIAL_YEAR', title: 'Financial-Year Report', description: 'Indian Financial Year (Apr–Mar) consolidated report.' },
  { type: 'COMPLETE_HISTORY', title: 'Complete Trade History', description: 'Full logical trade ledger with entry/exit averages and net P&L.' },
  { type: 'STOCK_WISE', title: 'Stock-Wise Performance', description: 'Symbol-level trades, win rate, and net P&L.' },
  { type: 'STRATEGY_WISE', title: 'Strategy-Wise Performance', description: 'Performance grouped by strategy and average R:R.' },
  { type: 'STYLE_WISE', title: 'Trading-Style Performance', description: 'Comparison across Intraday, Swing, and Positional styles.' },
  { type: 'CHARGES', title: 'Charges Breakdown Report', description: 'Itemized Brokerage, STT, Exchange, GST, SEBI, Stamp Duty.' },
  { type: 'PNL', title: 'Profit & Loss Statement', description: 'Reconciled Gross P&L, Charges, Net Realized & Unrealized P&L.' },
  { type: 'PSYCHOLOGY', title: 'Trading Psychology Report', description: 'Discipline score, plan adherence, emotions, and mistakes.' },
];

export interface ReportTableData {
  title: string;
  subtitle: string;
  headers: string[];
  rows: Array<Array<string | number>>;
  summaryPairs?: Array<{ label: string; value: string }>;
}

function getISOWeekKey(dateStr: string): string {
  const dt = new Date(`${dateStr}T00:00:00Z`);
  const dayNum = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((dt.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function buildReportData(
  type: ReportType,
  trades: ComputedTrade[],
  strategies: TradingStrategy[],
  journalEntries: DailyJournalEntry[],
  dateLabel: string,
  fyStartMonth = 4,
): ReportTableData {
  const stratNameMap = new Map(strategies.map((s) => [s.id, s.name]));
  const metrics = computePerformanceMetrics(trades);
  const baseSummary = [
    { label: 'Total Trades', value: String(metrics.totalTrades) },
    { label: 'Closed Trades', value: String(metrics.closedTrades) },
    { label: 'Gross Realized P&L', value: formatINR(metrics.grossRealizedPnl, true) },
    { label: 'Total Charges', value: formatINR(metrics.totalCharges) },
    { label: 'Net Realized P&L', value: formatINR(metrics.netRealizedPnl, true) },
  ];

  switch (type) {
    case 'DAILY': {
      const rows = groupPnlByPeriod(trades, 'DAILY', fyStartMonth).map((r) => [
        r.period,
        r.trades,
        r.wins,
        r.losses,
        `${r.winRatePct}%`,
        r.grossPnl,
        r.charges,
        r.netPnl,
      ]);
      return {
        title: 'Daily Trading Report',
        subtitle: dateLabel,
        headers: ['Date', 'Trades', 'Wins', 'Losses', 'Win %', 'Gross P&L (INR)', 'Charges (INR)', 'Net P&L (INR)'],
        rows,
        summaryPairs: baseSummary,
      };
    }
    case 'WEEKLY': {
      const map = new Map<string, ComputedTrade[]>();
      for (const t of trades) {
        if (t.totalExitQty === 0 && t.derivedStatus === 'OPEN') continue;
        const dk = t.lastExitAt ? toISTDateKey(t.lastExitAt) : t.trade.trade_date;
        const wk = getISOWeekKey(dk);
        const list = map.get(wk) ?? [];
        list.push(t);
        map.set(wk, list);
      }
      const rows = Array.from(map.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([wk, list]) => {
          const m = computePerformanceMetrics(list);
          return [
            wk,
            m.totalTrades,
            m.winningTrades,
            m.losingTrades,
            `${m.winRatePct}%`,
            m.grossRealizedPnl,
            m.totalCharges,
            m.netRealizedPnl,
          ];
        });
      return {
        title: 'Weekly Trading Report',
        subtitle: dateLabel,
        headers: ['Week', 'Trades', 'Wins', 'Losses', 'Win %', 'Gross P&L (INR)', 'Charges (INR)', 'Net P&L (INR)'],
        rows,
        summaryPairs: baseSummary,
      };
    }
    case 'MONTHLY': {
      const rows = groupPnlByPeriod(trades, 'MONTHLY', fyStartMonth).map((r) => [
        r.period,
        r.trades,
        r.wins,
        r.losses,
        `${r.winRatePct}%`,
        r.grossPnl,
        r.charges,
        r.netPnl,
      ]);
      return {
        title: 'Monthly Trading Report',
        subtitle: dateLabel,
        headers: ['Month', 'Trades', 'Wins', 'Losses', 'Win %', 'Gross P&L (INR)', 'Charges (INR)', 'Net P&L (INR)'],
        rows,
        summaryPairs: baseSummary,
      };
    }
    case 'QUARTERLY': {
      const rows = groupPnlByPeriod(trades, 'QUARTERLY', fyStartMonth).map((r) => [
        r.period,
        r.trades,
        r.wins,
        r.losses,
        `${r.winRatePct}%`,
        r.grossPnl,
        r.charges,
        r.netPnl,
      ]);
      return {
        title: 'Quarterly Trading Report',
        subtitle: dateLabel,
        headers: ['Quarter', 'Trades', 'Wins', 'Losses', 'Win %', 'Gross P&L (INR)', 'Charges (INR)', 'Net P&L (INR)'],
        rows,
        summaryPairs: baseSummary,
      };
    }
    case 'FINANCIAL_YEAR': {
      const rows = groupPnlByPeriod(trades, 'FY', fyStartMonth).map((r) => [
        r.period,
        r.trades,
        r.wins,
        r.losses,
        `${r.winRatePct}%`,
        r.grossPnl,
        r.charges,
        r.netPnl,
      ]);
      return {
        title: 'Indian Financial-Year Trading Report',
        subtitle: dateLabel,
        headers: ['Financial Year', 'Trades', 'Wins', 'Losses', 'Win %', 'Gross P&L (INR)', 'Charges (INR)', 'Net P&L (INR)'],
        rows,
        summaryPairs: baseSummary,
      };
    }
    case 'COMPLETE_HISTORY':
    case 'PNL': {
      const rows = trades.map((ct) => [
        ct.trade.trade_code,
        ct.trade.trade_date,
        ct.trade.symbol,
        ct.trade.exchange,
        ct.trade.trading_style,
        ct.trade.direction,
        ct.totalEntryQty,
        ct.avgEntryPrice,
        ct.avgExitPrice ?? '',
        ct.grossRealizedPnl,
        ct.totalCharges,
        ct.netRealizedPnl,
        ct.derivedStatus,
        ct.trade.strategy_id ? (stratNameMap.get(ct.trade.strategy_id) ?? '') : '',
      ]);
      return {
        title: type === 'PNL' ? 'Profit & Loss Statement' : 'Complete Trade History',
        subtitle: dateLabel,
        headers: [
          'Trade ID',
          'Date',
          'Symbol',
          'Exch',
          'Style',
          'Dir',
          'Qty',
          'Avg Entry',
          'Avg Exit',
          'Gross P&L',
          'Charges',
          'Net P&L',
          'Status',
          'Strategy',
        ],
        rows,
        summaryPairs: baseSummary,
      };
    }
    case 'STOCK_WISE': {
      const rows = groupPerformanceBySymbol(trades).map((r) => [
        r.label,
        r.trades,
        r.closedTrades,
        r.wins,
        r.losses,
        `${r.winRatePct}%`,
        r.grossPnl,
        r.charges,
        r.netPnl,
      ]);
      return {
        title: 'Stock-Wise Performance Report',
        subtitle: dateLabel,
        headers: ['Stock', 'Trades', 'Closed', 'Wins', 'Losses', 'Win %', 'Gross P&L', 'Charges', 'Net P&L'],
        rows,
        summaryPairs: baseSummary,
      };
    }
    case 'STRATEGY_WISE': {
      const rows = groupPerformanceByStrategy(trades, strategies).map((r) => [
        r.label,
        r.trades,
        r.closedTrades,
        r.wins,
        r.losses,
        `${r.winRatePct}%`,
        r.avgRiskReward ?? '—',
        r.grossPnl,
        r.charges,
        r.netPnl,
      ]);
      return {
        title: 'Strategy-Wise Performance Report',
        subtitle: dateLabel,
        headers: [
          'Strategy',
          'Trades',
          'Closed',
          'Wins',
          'Losses',
          'Win %',
          'Avg R:R',
          'Gross P&L',
          'Charges',
          'Net P&L',
        ],
        rows,
        summaryPairs: baseSummary,
      };
    }
    case 'STYLE_WISE': {
      const rows = groupPerformanceByStyle(trades).map((r) => [
        r.label,
        r.trades,
        r.closedTrades,
        r.wins,
        r.losses,
        `${r.winRatePct}%`,
        r.grossPnl,
        r.charges,
        r.netPnl,
      ]);
      return {
        title: 'Trading-Style Performance Report',
        subtitle: dateLabel,
        headers: ['Style', 'Trades', 'Closed', 'Wins', 'Losses', 'Win %', 'Gross P&L', 'Charges', 'Net P&L'],
        rows,
        summaryPairs: baseSummary,
      };
    }
    case 'CHARGES': {
      const rows = trades.flatMap((ct) =>
        ct.transactions.map((tx) => [
          ct.trade.trade_code,
          formatDateIST(tx.transaction_time),
          tx.symbol,
          tx.exchange,
          tx.transaction_type,
          tx.quantity,
          tx.execution_price,
          tx.brokerage,
          tx.stt,
          tx.exchange_charges,
          tx.gst,
          tx.sebi_charges,
          tx.stamp_duty,
          tx.other_charges,
          tx.total_charges,
        ]),
      );
      return {
        title: 'Brokerage & Statutory Charges Report',
        subtitle: dateLabel,
        headers: [
          'Trade ID',
          'Date',
          'Symbol',
          'Exch',
          'Side',
          'Qty',
          'Price',
          'Brokerage',
          'STT',
          'Exch Chg',
          'GST',
          'SEBI',
          'Stamp Duty',
          'Other',
          'Total',
        ],
        rows,
        summaryPairs: [{ label: 'Total Charges Paid', value: formatINR(metrics.totalCharges) }],
      };
    }
    case 'PSYCHOLOGY': {
      const rows = journalEntries.map((j) => [
        j.journal_date,
        j.emotion_before ?? '',
        j.emotion_after ?? '',
        j.confidence_level ?? '',
        j.discipline_score ?? '',
        j.followed_plan ? 'Yes' : 'No',
        j.mistakes.join('; '),
        j.lessons_learned ?? '',
      ]);
      return {
        title: 'Trading Psychology Report',
        subtitle: dateLabel,
        headers: [
          'Date',
          'Pre-Trade Emotion',
          'Post-Exit Emotion',
          'Confidence',
          'Discipline',
          'Followed Plan',
          'Mistakes',
          'Lessons Learned',
        ],
        rows,
      };
    }
  }
}

export async function exportReportFile(
  report: ReportTableData,
  format: ExportFormat,
  fileBaseName: string,
): Promise<void> {
  if (format === 'CSV') {
    const csv = Papa.unparse({
      fields: report.headers,
      data: report.rows,
    });
    triggerBlobDownload(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), `${fileBaseName}.csv`);
    return;
  }

  if (format === 'XLSX') {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'EquityLedger Personal Trading Journal';
    wb.created = new Date();
    const ws = wb.addWorksheet('Report');

    ws.addRow([report.title]);
    ws.addRow([report.subtitle]);
    ws.addRow([]);
    const headerRow = ws.addRow(report.headers);
    headerRow.font = { bold: true };
    report.rows.forEach((r) => ws.addRow(r));

    if (report.summaryPairs?.length) {
      ws.addRow([]);
      report.summaryPairs.forEach((p) => ws.addRow([p.label, p.value]));
    }

    const buffer = await wb.xlsx.writeBuffer();
    triggerBlobDownload(
      new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      `${fileBaseName}.xlsx`,
    );
    return;
  }

  // PDF Export
  const doc = new jsPDF({ orientation: report.headers.length > 8 ? 'landscape' : 'portrait' });
  doc.setFontSize(14);
  doc.text(report.title, 14, 16);
  doc.setFontSize(9);
  doc.setTextColor(100);
  doc.text(`${report.subtitle} | Generated IST: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`, 14, 22);

  let startY = 28;
  if (report.summaryPairs?.length) {
    const summaryText = report.summaryPairs.map((s) => `${s.label}: ${s.value}`).join('   |   ');
    doc.setFontSize(8.5);
    doc.setTextColor(40);
    doc.text(summaryText, 14, startY);
    startY += 6;
  }

  autoTable(doc, {
    startY,
    head: [report.headers],
    body: report.rows.map((r) => r.map((c) => String(c ?? ''))),
    styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: [15, 35, 66], textColor: 255 },
  });

  doc.save(`${fileBaseName}.pdf`);
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
