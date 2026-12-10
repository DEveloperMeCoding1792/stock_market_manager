import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const resetPasswordRequestSchema = z.object({
  email: z.string().email('Enter a valid email address'),
});

export const updatePasswordSchema = z
  .object({
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string().min(8, 'Confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

const optionalPositiveNumber = z.preprocess(
  (val) => (val === '' || val === null || val === undefined ? null : Number(val)),
  z.number().nonnegative('Must be zero or positive').nullable(),
);

export const tradeFormSchema = z.object({
  trade_date: z.string().min(10, 'Trade date is required'),
  stock_name: z.string().trim().min(1, 'Stock name is required').max(120),
  symbol: z
    .string()
    .trim()
    .min(1, 'Symbol is required')
    .max(30)
    .transform((v) => v.toUpperCase()),
  exchange: z.enum(['NSE', 'BSE']),
  trading_style: z.enum(['INTRADAY', 'SWING', 'POSITIONAL']),
  direction: z.enum(['LONG', 'SHORT']),
  broker_id: z.string().nullable().optional(),
  strategy_id: z.string().nullable().optional(),
  setup_name: z.string().trim().max(100).nullable().optional(),
  entry_date: z.string().nullable().optional(),
  exit_date: z.string().nullable().optional(),
  stop_loss: optionalPositiveNumber,
  target_price: optionalPositiveNumber,
  risk_amount: optionalPositiveNumber,
  entry_reasoning: z.string().max(4000).nullable().optional(),
  exit_reasoning: z.string().max(4000).nullable().optional(),
  notes: z.string().max(4000).nullable().optional(),
});

export const executionFormSchema = z.object({
  transaction_time: z.string().min(1, 'Execution date/time is required'),
  transaction_type: z.enum(['BUY', 'SELL']),
  quantity: z.coerce.number().int('Quantity must be a whole number').positive('Quantity must be > 0'),
  execution_price: z.coerce.number().positive('Execution price must be > 0'),
  broker_id: z.string().nullable().optional(),
  brokerage: z.coerce.number().min(0).default(0),
  stt: z.coerce.number().min(0).default(0),
  exchange_charges: z.coerce.number().min(0).default(0),
  gst: z.coerce.number().min(0).default(0),
  sebi_charges: z.coerce.number().min(0).default(0),
  stamp_duty: z.coerce.number().min(0).default(0),
  other_charges: z.coerce.number().min(0).default(0),
  transaction_ref: z.string().trim().max(120).nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
});

export const brokerSchema = z.object({
  name: z.string().trim().min(1, 'Broker name is required').max(80),
  code: z.string().trim().min(1, 'Code is required').max(20).transform((v) => v.toUpperCase()),
  brokerage_type: z.enum(['FLAT', 'PERCENTAGE', 'ZERO']),
  brokerage_value: z.coerce.number().min(0),
  brokerage_max: optionalPositiveNumber,
  stt_intraday_sell_pct: z.coerce.number().min(0),
  stt_delivery_pct: z.coerce.number().min(0),
  exchange_txn_nse_pct: z.coerce.number().min(0),
  exchange_txn_bse_pct: z.coerce.number().min(0),
  sebi_charges_pct: z.coerce.number().min(0),
  gst_pct: z.coerce.number().min(0),
  stamp_duty_delivery_pct: z.coerce.number().min(0),
  stamp_duty_intraday_pct: z.coerce.number().min(0),
  dp_charge_per_sell: z.coerce.number().min(0),
  charge_rates_effective_from: z.string().nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
  is_default: z.boolean().default(false),
});

export const strategySchema = z.object({
  name: z.string().trim().min(1, 'Strategy name is required').max(80),
  description: z.string().max(1000).nullable().optional(),
  default_style: z.enum(['INTRADAY', 'SWING', 'POSITIONAL']).nullable().optional(),
  target_rr: optionalPositiveNumber,
  is_active: z.boolean().default(true),
});

export const psychologyEntrySchema = z.object({
  journal_date: z.string().min(10, 'Date is required'),
  trade_id: z.string().nullable().optional(),
  pre_market_view: z.string().max(3000).nullable().optional(),
  entry_reasoning: z.string().max(3000).nullable().optional(),
  emotion_before: z.string().max(100).nullable().optional(),
  confidence_level: z.coerce.number().int().min(1).max(10).nullable().optional(),
  followed_plan: z.boolean().default(true),
  emotion_after: z.string().max(100).nullable().optional(),
  mistakes: z.array(z.string()).default([]),
  lessons_learned: z.string().max(3000).nullable().optional(),
  discipline_score: z.coerce.number().int().min(1).max(10).nullable().optional(),
  daily_reflection: z.string().max(4000).nullable().optional(),
});

export const watchlistItemSchema = z.object({
  watchlist_id: z.string().min(1, 'Watchlist is required'),
  stock_name: z.string().trim().min(1, 'Stock name is required').max(120),
  symbol: z.string().trim().min(1, 'Symbol is required').max(30).transform((v) => v.toUpperCase()),
  exchange: z.enum(['NSE', 'BSE']),
  planned_entry: optionalPositiveNumber,
  planned_target: optionalPositiveNumber,
  planned_stop_loss: optionalPositiveNumber,
  strategy_id: z.string().nullable().optional(),
  research_notes: z.string().max(3000).nullable().optional(),
  technical_observations: z.string().max(3000).nullable().optional(),
  status: z.enum(['WATCHING', 'READY', 'EXECUTED', 'REMOVED']).default('WATCHING'),
});

export const riskSettingsSchema = z.object({
  total_trading_capital: z.coerce.number().min(0, 'Capital cannot be negative'),
  max_risk_per_trade_pct: z.coerce.number().min(0).max(100),
  max_risk_per_trade_amt: optionalPositiveNumber,
  max_daily_loss_amt: z.coerce.number().min(0),
  max_monthly_loss_amt: z.coerce.number().min(0),
  max_open_exposure_pct: z.coerce.number().min(0).max(100),
  preferred_rr_ratio: z.coerce.number().positive('Risk/Reward must be > 0'),
});

export const documentUploadMetaSchema = z.object({
  title: z.string().trim().min(1, 'Document title is required').max(150),
  broker_id: z.string().nullable().optional(),
  category: z.enum([
    'CONTRACT_NOTE',
    'DAILY_STATEMENT',
    'PNL_STATEMENT',
    'LEDGER_STATEMENT',
    'TAX_STATEMENT',
    'TRADE_SCREENSHOT',
    'OTHER',
  ]),
  statement_date: z.string().nullable().optional(),
  description: z.string().max(1000).nullable().optional(),
  trade_ids: z.array(z.string()).default([]),
});
