export type Exchange = 'NSE' | 'BSE';
export type MarketSegment = 'EQUITY';
export type TradingStyle = 'INTRADAY' | 'SWING' | 'POSITIONAL';
export type TradeDirection = 'LONG' | 'SHORT';
export type TradeStatus = 'OPEN' | 'PARTIAL' | 'CLOSED';
export type TransactionType = 'BUY' | 'SELL';
export type TransactionSource = 'MANUAL' | 'CSV_IMPORT' | 'XLSX_IMPORT';
export type BrokerageType = 'FLAT' | 'PERCENTAGE' | 'ZERO';
export type ThemeMode = 'dark' | 'light';

export type DocumentCategory =
  | 'CONTRACT_NOTE'
  | 'DAILY_STATEMENT'
  | 'PNL_STATEMENT'
  | 'LEDGER_STATEMENT'
  | 'TAX_STATEMENT'
  | 'TRADE_SCREENSHOT'
  | 'OTHER';

export type ImportStatus = 'NOT_IMPORTED' | 'IMPORTED' | 'PARTIAL';
export type WatchlistItemStatus = 'WATCHING' | 'READY' | 'EXECUTED' | 'REMOVED';

export type DateRangePreset =
  | 'TODAY'
  | 'THIS_WEEK'
  | 'THIS_MONTH'
  | 'LAST_MONTH'
  | 'CURRENT_FY'
  | 'PREVIOUS_FY'
  | 'CALENDAR_YEAR'
  | 'ALL_TIME'
  | 'CUSTOM';

export interface DateRangeFilterValue {
  preset: DateRangePreset;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
}

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  timezone: string;
  default_currency: string;
  created_at: string;
  updated_at: string;
}

export interface Broker {
  id: string;
  user_id: string;
  name: string;
  code: string;
  brokerage_type: BrokerageType;
  brokerage_value: number;
  brokerage_max: number | null;
  stt_intraday_sell_pct: number;
  stt_delivery_pct: number;
  exchange_txn_nse_pct: number;
  exchange_txn_bse_pct: number;
  sebi_charges_pct: number;
  gst_pct: number;
  stamp_duty_delivery_pct: number;
  stamp_duty_intraday_pct: number;
  dp_charge_per_sell: number;
  charge_rates_effective_from: string | null;
  notes: string | null;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface TradingStrategy {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  default_style: TradingStyle | null;
  target_rr: number | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Trade {
  id: string;
  user_id: string;
  trade_code: string;
  trade_date: string; // YYYY-MM-DD
  stock_name: string;
  symbol: string;
  exchange: Exchange;
  market_segment: MarketSegment;
  currency: string;
  trading_style: TradingStyle;
  direction: TradeDirection;
  broker_id: string | null;
  strategy_id: string | null;
  setup_name: string | null;
  entry_date: string | null;
  exit_date: string | null;
  stop_loss: number | null;
  target_price: number | null;
  risk_amount: number | null;
  entry_reasoning: string | null;
  exit_reasoning: string | null;
  notes: string | null;
  status: TradeStatus;
  created_at: string;
  updated_at: string;
}

export interface TradeTransaction {
  id: string;
  user_id: string;
  trade_id: string;
  broker_id: string | null;
  transaction_time: string;
  symbol: string;
  exchange: Exchange;
  transaction_type: TransactionType;
  quantity: number;
  execution_price: number;
  brokerage: number;
  stt: number;
  exchange_charges: number;
  gst: number;
  sebi_charges: number;
  stamp_duty: number;
  other_charges: number;
  total_charges: number;
  transaction_ref: string | null;
  source: TransactionSource;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface StockPrice {
  id: string;
  user_id: string;
  symbol: string;
  exchange: Exchange;
  current_price: number;
  price_updated_at: string;
  source: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface TradeDocument {
  id: string;
  user_id: string;
  broker_id: string | null;
  title: string;
  file_name: string;
  file_ext: string;
  mime_type: string;
  file_size_bytes: number;
  file_sha256: string | null;
  storage_bucket: string;
  storage_path: string;
  category: DocumentCategory;
  statement_date: string | null;
  description: string | null;
  import_status: ImportStatus;
  created_at: string;
  updated_at: string;
}

export interface DocumentTradeMapping {
  id: string;
  user_id: string;
  document_id: string;
  trade_id: string;
  notes: string | null;
  created_at: string;
}

export interface DailyJournalEntry {
  id: string;
  user_id: string;
  journal_date: string;
  trade_id: string | null;
  pre_market_view: string | null;
  entry_reasoning: string | null;
  emotion_before: string | null;
  confidence_level: number | null;
  followed_plan: boolean;
  emotion_after: string | null;
  mistakes: string[];
  lessons_learned: string | null;
  discipline_score: number | null;
  daily_reflection: string | null;
  created_at: string;
  updated_at: string;
}

export interface Watchlist {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface WatchlistItem {
  id: string;
  user_id: string;
  watchlist_id: string;
  stock_name: string;
  symbol: string;
  exchange: Exchange;
  planned_entry: number | null;
  planned_target: number | null;
  planned_stop_loss: number | null;
  strategy_id: string | null;
  research_notes: string | null;
  technical_observations: string | null;
  status: WatchlistItemStatus;
  executed_trade_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface RiskSettings {
  id: string;
  user_id: string;
  total_trading_capital: number;
  max_risk_per_trade_pct: number;
  max_risk_per_trade_amt: number | null;
  max_daily_loss_amt: number;
  max_monthly_loss_amt: number;
  max_open_exposure_pct: number;
  preferred_rr_ratio: number;
  created_at: string;
  updated_at: string;
}

export interface UserSettings {
  id: string;
  user_id: string;
  default_exchange: Exchange;
  default_trading_style: TradingStyle;
  fy_start_month: number;
  theme: ThemeMode;
  currency_format: string;
  date_format: string;
  created_at: string;
  updated_at: string;
}

export interface AuditLog {
  id: string;
  user_id: string;
  entity_type: string;
  entity_id: string | null;
  action: string;
  details: Record<string, unknown>;
  created_at: string;
}
