import type { DocumentCategory, Exchange, TradingStyle, WatchlistItemStatus } from '../types/domain';

export const EXCHANGES: { value: Exchange; label: string }[] = [
  { value: 'NSE', label: 'NSE (National Stock Exchange)' },
  { value: 'BSE', label: 'BSE (Bombay Stock Exchange)' },
];

export const TRADING_STYLES: { value: TradingStyle; label: string; description: string }[] = [
  { value: 'INTRADAY', label: 'Intraday', description: 'Same-day square off (MIS)' },
  { value: 'SWING', label: 'Swing', description: 'Short-term delivery (2–30 days)' },
  { value: 'POSITIONAL', label: 'Positional', description: 'Medium/long-term delivery (30+ days)' },
];

export const DOCUMENT_CATEGORIES: { value: DocumentCategory; label: string }[] = [
  { value: 'CONTRACT_NOTE', label: 'Contract Note' },
  { value: 'DAILY_STATEMENT', label: 'Daily Trade Statement' },
  { value: 'PNL_STATEMENT', label: 'P&L Statement' },
  { value: 'LEDGER_STATEMENT', label: 'Ledger Statement' },
  { value: 'TAX_STATEMENT', label: 'Tax / Turnover Statement' },
  { value: 'TRADE_SCREENSHOT', label: 'Trade Screenshot' },
  { value: 'OTHER', label: 'Other Document' },
];

export const WATCHLIST_STATUSES: { value: WatchlistItemStatus; label: string }[] = [
  { value: 'WATCHING', label: 'Watching' },
  { value: 'READY', label: 'Ready' },
  { value: 'EXECUTED', label: 'Executed' },
  { value: 'REMOVED', label: 'Removed' },
];

export const EMOTION_OPTIONS = [
  'Calm & Focused',
  'Confident',
  'Cautious',
  'FOMO',
  'Anxious',
  'Impatient',
  'Overconfident',
  'Revenge Mindset',
  'Frustrated',
  'Relieved',
];

export const COMMON_MISTAKES = [
  'Entered without confirmation',
  'Moved stop-loss wider',
  'Skipped stop-loss',
  'Oversized position',
  'FOMO / Chased breakout',
  'Revenge trade after loss',
  'Exited winner too early',
  'Averaged down a loser',
  'Traded against market trend',
  'Overtrading',
];

/**
 * Default Indian Equity Charge Profile (Reference effective from Oct 2024).
 * Users can override any rate per broker or enter exact charges per execution.
 */
export const DEFAULT_INDIA_CHARGE_RATES = {
  effectiveFrom: '2024-10-01',
  assumptions: [
    'Equity Intraday STT: 0.025% on sell turnover only.',
    'Equity Delivery (Swing/Positional) STT: 0.10% on both buy and sell turnover.',
    'Exchange Txn Charge: NSE 0.00297% | BSE 0.00375% (true-to-label flat structure).',
    'SEBI Turnover Fee: ₹10 per crore (0.0001%).',
    'GST: 18% on (Brokerage + Exchange Txn Charges + SEBI Charges).',
    'Stamp Duty: 0.015% on Delivery Buy | 0.003% on Intraday Buy (buy-side only).',
    'DP Charges: Configurable per delivery sell event (default ₹15.93 incl. GST; optional).',
  ],
  brokerage_type: 'FLAT' as const,
  brokerage_value: 20,
  brokerage_max: 20,
  stt_intraday_sell_pct: 0.025,
  stt_delivery_pct: 0.1,
  exchange_txn_nse_pct: 0.00297,
  exchange_txn_bse_pct: 0.00375,
  sebi_charges_pct: 0.0001,
  gst_pct: 18,
  stamp_duty_delivery_pct: 0.015,
  stamp_duty_intraday_pct: 0.003,
  dp_charge_per_sell: 0,
};

export const ALLOWED_DOCUMENT_EXTENSIONS = ['pdf', 'csv', 'xlsx', 'jpg', 'jpeg', 'png'] as const;
export const MAX_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
