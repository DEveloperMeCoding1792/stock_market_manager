-- ============================================================================
-- Personal Equity Trading Journal - Initial PostgreSQL Schema & Security RLS
-- Target: Supabase PostgreSQL (Free Tier Compatible)
-- Market Scope: Indian Equities (NSE / BSE) - Intraday, Swing, Positional
-- ============================================================================

-- Enable required extensions
create extension if not exists "pgcrypto";

-- ============================================================================
-- Helper function for automatic updated_at timestamps
-- ============================================================================
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- 1. PROFILES (Single-owner personal profile linked to auth.users)
-- ============================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default 'Trader',
  email text not null,
  timezone text not null default 'Asia/Kolkata',
  default_currency text not null default 'INR',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Defense-in-depth: prevent more than one owner profile from being created
create or replace function public.enforce_single_owner_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select count(*) from public.profiles where id <> new.id) >= 1 then
    raise exception 'Single-owner application: additional user profiles are prohibited.';
  end if;
  return new;
end;
$$;

create trigger trg_enforce_single_owner_profile
  before insert on public.profiles
  for each row execute function public.enforce_single_owner_profile();

-- ============================================================================
-- 2. BROKERS & CONFIGURABLE CHARGE PROFILES
-- ============================================================================
create table if not exists public.brokers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  code text not null,
  brokerage_type text not null default 'FLAT' check (brokerage_type in ('FLAT', 'PERCENTAGE', 'ZERO')),
  brokerage_value numeric(14,4) not null default 20.0000 check (brokerage_value >= 0),
  brokerage_max numeric(14,4) check (brokerage_max is null or brokerage_max >= 0),
  stt_intraday_sell_pct numeric(10,6) not null default 0.025000 check (stt_intraday_sell_pct >= 0),
  stt_delivery_pct numeric(10,6) not null default 0.100000 check (stt_delivery_pct >= 0),
  exchange_txn_nse_pct numeric(10,6) not null default 0.002970 check (exchange_txn_nse_pct >= 0),
  exchange_txn_bse_pct numeric(10,6) not null default 0.003750 check (exchange_txn_bse_pct >= 0),
  sebi_charges_pct numeric(10,6) not null default 0.000100 check (sebi_charges_pct >= 0),
  gst_pct numeric(10,4) not null default 18.0000 check (gst_pct >= 0),
  stamp_duty_delivery_pct numeric(10,6) not null default 0.015000 check (stamp_duty_delivery_pct >= 0),
  stamp_duty_intraday_pct numeric(10,6) not null default 0.003000 check (stamp_duty_intraday_pct >= 0),
  dp_charge_per_sell numeric(14,4) not null default 15.9300 check (dp_charge_per_sell >= 0),
  charge_rates_effective_from date default '2024-10-01',
  notes text,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, name)
);

create index idx_brokers_user_id on public.brokers(user_id);

create trigger trg_brokers_updated_at
  before update on public.brokers
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 3. TRADING STRATEGIES
-- ============================================================================
create table if not exists public.trading_strategies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text,
  default_style text check (default_style in ('INTRADAY', 'SWING', 'POSITIONAL')),
  target_rr numeric(10,2) check (target_rr is null or target_rr > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, name)
);

create index idx_trading_strategies_user_id on public.trading_strategies(user_id);

create trigger trg_trading_strategies_updated_at
  before update on public.trading_strategies
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 4. TRADES (Logical trades; extensible market_segment & currency)
-- ============================================================================
create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  trade_code text not null,
  trade_date date not null,
  stock_name text not null,
  symbol text not null,
  exchange text not null check (exchange in ('NSE', 'BSE')),
  market_segment text not null default 'EQUITY' check (market_segment in ('EQUITY')),
  currency text not null default 'INR',
  trading_style text not null check (trading_style in ('INTRADAY', 'SWING', 'POSITIONAL')),
  direction text not null check (direction in ('LONG', 'SHORT')),
  broker_id uuid references public.brokers(id) on delete set null,
  strategy_id uuid references public.trading_strategies(id) on delete set null,
  setup_name text,
  entry_date timestamptz,
  exit_date timestamptz,
  stop_loss numeric(14,4) check (stop_loss is null or stop_loss >= 0),
  target_price numeric(14,4) check (target_price is null or target_price >= 0),
  risk_amount numeric(16,4) check (risk_amount is null or risk_amount >= 0),
  entry_reasoning text,
  exit_reasoning text,
  notes text,
  status text not null default 'OPEN' check (status in ('OPEN', 'PARTIAL', 'CLOSED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, trade_code)
);

create index idx_trades_user_date on public.trades(user_id, trade_date desc);
create index idx_trades_user_symbol on public.trades(user_id, symbol);
create index idx_trades_user_status on public.trades(user_id, status);
create index idx_trades_strategy on public.trades(strategy_id);

create trigger trg_trades_updated_at
  before update on public.trades
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 5. TRADE TRANSACTIONS (Individual BUY/SELL executions ledger)
-- ============================================================================
create table if not exists public.trade_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  trade_id uuid not null references public.trades(id) on delete cascade,
  broker_id uuid references public.brokers(id) on delete set null,
  transaction_time timestamptz not null,
  symbol text not null,
  exchange text not null check (exchange in ('NSE', 'BSE')),
  transaction_type text not null check (transaction_type in ('BUY', 'SELL')),
  quantity integer not null check (quantity > 0),
  execution_price numeric(14,4) not null check (execution_price > 0),
  brokerage numeric(14,4) not null default 0 check (brokerage >= 0),
  stt numeric(14,4) not null default 0 check (stt >= 0),
  exchange_charges numeric(14,4) not null default 0 check (exchange_charges >= 0),
  gst numeric(14,4) not null default 0 check (gst >= 0),
  sebi_charges numeric(14,4) not null default 0 check (sebi_charges >= 0),
  stamp_duty numeric(14,4) not null default 0 check (stamp_duty >= 0),
  other_charges numeric(14,4) not null default 0 check (other_charges >= 0),
  total_charges numeric(14,4) generated always as (
    brokerage + stt + exchange_charges + gst + sebi_charges + stamp_duty + other_charges
  ) stored,
  transaction_ref text,
  source text not null default 'MANUAL' check (source in ('MANUAL', 'CSV_IMPORT', 'XLSX_IMPORT')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_txns_user_trade on public.trade_transactions(user_id, trade_id);
create index idx_txns_user_time on public.trade_transactions(user_id, transaction_time asc);
create unique index idx_txns_unique_ref
  on public.trade_transactions(user_id, transaction_ref)
  where transaction_ref is not null and transaction_ref <> '';

create trigger trg_trade_transactions_updated_at
  before update on public.trade_transactions
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 6. STOCK PRICES (Manual current market prices with explicit update timestamp)
-- ============================================================================
create table if not exists public.stock_prices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  symbol text not null,
  exchange text not null check (exchange in ('NSE', 'BSE')),
  current_price numeric(14,4) not null check (current_price >= 0),
  price_updated_at timestamptz not null default now(),
  source text not null default 'MANUAL',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, symbol, exchange)
);

create index idx_stock_prices_user_symbol on public.stock_prices(user_id, symbol, exchange);

create trigger trg_stock_prices_updated_at
  before update on public.stock_prices
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 7. DERIVED POSITIONS VIEW (Read-only SQL view; no duplicated calculations)
-- ============================================================================
create or replace view public.positions_view
with (security_invoker = true)
as
select
  t.user_id,
  t.symbol,
  t.exchange,
  max(t.stock_name) as stock_name,
  coalesce(sum(case when tx.transaction_type = 'BUY' then tx.quantity else 0 end), 0) as total_bought_qty,
  coalesce(sum(case when tx.transaction_type = 'SELL' then tx.quantity else 0 end), 0) as total_sold_qty,
  coalesce(sum(case when tx.transaction_type = 'BUY' then tx.quantity else -tx.quantity end), 0) as net_quantity,
  coalesce(sum(case when tx.transaction_type = 'BUY' then tx.quantity * tx.execution_price else 0 end), 0) as total_buy_value,
  coalesce(sum(case when tx.transaction_type = 'SELL' then tx.quantity * tx.execution_price else 0 end), 0) as total_sell_value,
  coalesce(sum(tx.total_charges), 0) as total_charges,
  sp.current_price,
  sp.price_updated_at
from public.trades t
left join public.trade_transactions tx on tx.trade_id = t.id
left join public.stock_prices sp
  on sp.user_id = t.user_id and sp.symbol = t.symbol and sp.exchange = t.exchange
group by t.user_id, t.symbol, t.exchange, sp.current_price, sp.price_updated_at;

-- ============================================================================
-- 8. TRADE DOCUMENTS (Private Broker Statements & Screenshots Metadata)
-- ============================================================================
create table if not exists public.trade_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  broker_id uuid references public.brokers(id) on delete set null,
  title text not null,
  file_name text not null,
  file_ext text not null,
  mime_type text not null,
  file_size_bytes bigint not null check (file_size_bytes > 0),
  file_sha256 text,
  storage_bucket text not null default 'broker-statements',
  storage_path text not null unique,
  category text not null check (
    category in (
      'CONTRACT_NOTE',
      'DAILY_STATEMENT',
      'PNL_STATEMENT',
      'LEDGER_STATEMENT',
      'TAX_STATEMENT',
      'TRADE_SCREENSHOT',
      'OTHER'
    )
  ),
  statement_date date,
  description text,
  import_status text not null default 'NOT_IMPORTED' check (
    import_status in ('NOT_IMPORTED', 'IMPORTED', 'PARTIAL')
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_trade_documents_user_date on public.trade_documents(user_id, statement_date desc);
create unique index idx_trade_documents_sha256
  on public.trade_documents(user_id, file_sha256)
  where file_sha256 is not null and file_sha256 <> '';

create trigger trg_trade_documents_updated_at
  before update on public.trade_documents
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 9. DOCUMENT-TRADE MAPPINGS (Many-to-Many)
-- ============================================================================
create table if not exists public.document_trade_mappings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid not null references public.trade_documents(id) on delete cascade,
  trade_id uuid not null references public.trades(id) on delete cascade,
  notes text,
  created_at timestamptz not null default now(),
  unique (document_id, trade_id)
);

create index idx_doc_map_trade on public.document_trade_mappings(trade_id);
create index idx_doc_map_doc on public.document_trade_mappings(document_id);

-- ============================================================================
-- 10. DAILY JOURNAL (Trading Psychology & Reflections)
-- ============================================================================
create table if not exists public.daily_journal (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  journal_date date not null,
  trade_id uuid references public.trades(id) on delete set null,
  pre_market_view text,
  entry_reasoning text,
  emotion_before text,
  confidence_level integer check (confidence_level is null or (confidence_level between 1 and 10)),
  followed_plan boolean not null default true,
  emotion_after text,
  mistakes text[] not null default '{}',
  lessons_learned text,
  discipline_score integer check (discipline_score is null or (discipline_score between 1 and 10)),
  daily_reflection text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_daily_journal_user_date on public.daily_journal(user_id, journal_date desc);
create index idx_daily_journal_trade on public.daily_journal(trade_id);

create trigger trg_daily_journal_updated_at
  before update on public.daily_journal
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 11. WATCHLISTS & 12. WATCHLIST ITEMS
-- ============================================================================
create table if not exists public.watchlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, name)
);

create index idx_watchlists_user on public.watchlists(user_id);

create trigger trg_watchlists_updated_at
  before update on public.watchlists
  for each row execute function public.set_updated_at();

create table if not exists public.watchlist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  watchlist_id uuid not null references public.watchlists(id) on delete cascade,
  stock_name text not null,
  symbol text not null,
  exchange text not null check (exchange in ('NSE', 'BSE')),
  planned_entry numeric(14,4) check (planned_entry is null or planned_entry > 0),
  planned_target numeric(14,4) check (planned_target is null or planned_target > 0),
  planned_stop_loss numeric(14,4) check (planned_stop_loss is null or planned_stop_loss > 0),
  strategy_id uuid references public.trading_strategies(id) on delete set null,
  research_notes text,
  technical_observations text,
  status text not null default 'WATCHING' check (status in ('WATCHING', 'READY', 'EXECUTED', 'REMOVED')),
  executed_trade_id uuid references public.trades(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_watchlist_items_list on public.watchlist_items(watchlist_id);
create index idx_watchlist_items_user_status on public.watchlist_items(user_id, status);

create trigger trg_watchlist_items_updated_at
  before update on public.watchlist_items
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 13. RISK SETTINGS
-- ============================================================================
create table if not exists public.risk_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  total_trading_capital numeric(18,4) not null default 500000.0000 check (total_trading_capital >= 0),
  max_risk_per_trade_pct numeric(8,4) not null default 1.0000 check (max_risk_per_trade_pct >= 0 and max_risk_per_trade_pct <= 100),
  max_risk_per_trade_amt numeric(16,4) check (max_risk_per_trade_amt is null or max_risk_per_trade_amt >= 0),
  max_daily_loss_amt numeric(16,4) not null default 5000.0000 check (max_daily_loss_amt >= 0),
  max_monthly_loss_amt numeric(16,4) not null default 25000.0000 check (max_monthly_loss_amt >= 0),
  max_open_exposure_pct numeric(8,4) not null default 80.0000 check (max_open_exposure_pct >= 0 and max_open_exposure_pct <= 100),
  preferred_rr_ratio numeric(8,2) not null default 2.00 check (preferred_rr_ratio > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_risk_settings_updated_at
  before update on public.risk_settings
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 14. USER SETTINGS
-- ============================================================================
create table if not exists public.user_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  default_exchange text not null default 'NSE' check (default_exchange in ('NSE', 'BSE')),
  default_trading_style text not null default 'SWING' check (default_trading_style in ('INTRADAY', 'SWING', 'POSITIONAL')),
  fy_start_month integer not null default 4 check (fy_start_month between 1 and 12),
  theme text not null default 'dark' check (theme in ('dark', 'light')),
  currency_format text not null default 'en-IN',
  date_format text not null default 'DD MMM YYYY',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_user_settings_updated_at
  before update on public.user_settings
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 15. AUDIT LOGS
-- ============================================================================
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  entity_type text not null,
  entity_id uuid,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index idx_audit_logs_user_created on public.audit_logs(user_id, created_at desc);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) - STRICT OWNER-ONLY ACCESS ON ALL TABLES
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.brokers enable row level security;
alter table public.trading_strategies enable row level security;
alter table public.trades enable row level security;
alter table public.trade_transactions enable row level security;
alter table public.stock_prices enable row level security;
alter table public.trade_documents enable row level security;
alter table public.document_trade_mappings enable row level security;
alter table public.daily_journal enable row level security;
alter table public.watchlists enable row level security;
alter table public.watchlist_items enable row level security;
alter table public.risk_settings enable row level security;
alter table public.user_settings enable row level security;
alter table public.audit_logs enable row level security;

-- Profiles policies
create policy "profiles_owner_select" on public.profiles
  for select using (auth.uid() = id);
create policy "profiles_owner_insert" on public.profiles
  for insert with check (auth.uid() = id);
create policy "profiles_owner_update" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- Generic owner-only policies for all user_id tables
create policy "brokers_owner_all" on public.brokers
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "strategies_owner_all" on public.trading_strategies
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "trades_owner_all" on public.trades
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "trade_transactions_owner_all" on public.trade_transactions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "stock_prices_owner_all" on public.stock_prices
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "trade_documents_owner_all" on public.trade_documents
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "doc_trade_mappings_owner_all" on public.document_trade_mappings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "daily_journal_owner_all" on public.daily_journal
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "watchlists_owner_all" on public.watchlists
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "watchlist_items_owner_all" on public.watchlist_items
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "risk_settings_owner_all" on public.risk_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "user_settings_owner_all" on public.user_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "audit_logs_owner_select" on public.audit_logs
  for select using (auth.uid() = user_id);
create policy "audit_logs_owner_insert" on public.audit_logs
  for insert with check (auth.uid() = user_id);

-- ============================================================================
-- PRIVATE SUPABASE STORAGE BUCKET & OWNER-ONLY STORAGE POLICIES
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'broker-statements',
  'broker-statements',
  false,
  10485760, -- 10 MB per file (free-tier safe)
  array[
    'application/pdf',
    'text/csv',
    'application/csv',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/jpeg',
    'image/png'
  ]
)
on conflict (id) do update set
  public = false,
  file_size_limit = 10485760;

-- Files stored under path: <auth.uid()>/<year>/<uuid>-<filename>
create policy "storage_owner_select" on storage.objects
  for select
  using (
    bucket_id = 'broker-statements'
    and auth.role() = 'authenticated'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "storage_owner_insert" on storage.objects
  for insert
  with check (
    bucket_id = 'broker-statements'
    and auth.role() = 'authenticated'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "storage_owner_update" on storage.objects
  for update
  using (
    bucket_id = 'broker-statements'
    and auth.role() = 'authenticated'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'broker-statements'
    and auth.role() = 'authenticated'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "storage_owner_delete" on storage.objects
  for delete
  using (
    bucket_id = 'broker-statements'
    and auth.role() = 'authenticated'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ============================================================================
-- LEAST-PRIVILEGE TABLE GRANTS FOR AUTHENTICATED OWNER ROLE
-- ============================================================================
grant usage on schema public to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.brokers to authenticated;
grant select, insert, update, delete on public.trading_strategies to authenticated;
grant select, insert, update, delete on public.trades to authenticated;
grant select, insert, update, delete on public.trade_transactions to authenticated;
grant select, insert, update, delete on public.stock_prices to authenticated;
grant select on public.positions_view to authenticated;
grant select, insert, update, delete on public.trade_documents to authenticated;
grant select, insert, update, delete on public.document_trade_mappings to authenticated;
grant select, insert, update, delete on public.daily_journal to authenticated;
grant select, insert, update, delete on public.watchlists to authenticated;
grant select, insert, update, delete on public.watchlist_items to authenticated;
grant select, insert, update, delete on public.risk_settings to authenticated;
grant select, insert, update, delete on public.user_settings to authenticated;
grant select, insert on public.audit_logs to authenticated;
