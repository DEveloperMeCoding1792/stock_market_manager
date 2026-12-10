# Database Architecture & Security Documentation

Migration file: [0001_initial_schema.sql](file:///c:/Users/sahil.gupta/personal-equity-trading-journal/supabase/migrations/0001_initial_schema.sql)

## Entity Relationship Summary

| Table | Purpose | Key Relationships |
| --- | --- | --- |
| `profiles` | Single-owner profile (timezone IST, currency INR) | `id` PK -> `auth.users(id)` |
| `brokers` | Configurable Indian broker & statutory charge profiles | `user_id` -> `auth.users(id)` |
| `trading_strategies` | Strategy catalog & target R:R | `user_id` -> `auth.users(id)` |
| `trades` | Logical equity trades (NSE/BSE, Intraday/Swing/Positional) | `broker_id` -> `brokers`, `strategy_id` -> `trading_strategies` |
| `trade_transactions` | Individual BUY/SELL execution ledger + itemized charges | `trade_id` -> `trades` (`ON DELETE CASCADE`) |
| `stock_prices` | Manual current market prices with `price_updated_at` | Unique `(user_id, symbol, exchange)` |
| `positions_view` | Read-only SQL view deriving symbol-level quantities & values | Aggregates `trades` + `trade_transactions` + `stock_prices` |
| `trade_documents` | Metadata & SHA-256 hash for private uploaded statements | Unique `(user_id, file_sha256)` |
| `document_trade_mappings` | Many-to-many linking between documents and trades | `document_id` -> `trade_documents`, `trade_id` -> `trades` |
| `daily_journal` | Trading psychology, discipline scores & mistake logs | Optional `trade_id` -> `trades` |
| `watchlists` & `watchlist_items` | Multi-watchlist stock research & trade planning | `watchlist_id` -> `watchlists` |
| `risk_settings` | Personal capital, daily/monthly loss & exposure limits | Unique `user_id` |
| `user_settings` | Theme, default exchange/style, Indian FY start month | Unique `user_id` |
| `audit_logs` | Non-blocking trail of trade/document/risk mutations | `user_id` -> `auth.users(id)` |

## Derived vs Persisted Values

- **Persisted**: Raw execution quantities, prices, itemized charges, and `total_charges` (PostgreSQL `GENERATED ALWAYS AS` column on `trade_transactions`), plus logical trade metadata (`trades.status` synced on execution changes).
- **Calculated Dynamically**: Weighted average entry/exit price, FIFO/weighted-average partial exit P&L, allocated charges, unrealized P&L, win rate, profit factor, expectancy, drawdown, and streaks are computed in `src/engine/` from raw executions so values never drift or duplicate.

## Security & Privacy Controls

1. **Row Level Security (RLS)** is enabled on all 14 tables with `auth.uid() = user_id` (`auth.uid() = id` on `profiles`).
2. **Single-Owner Database Trigger**: `trg_enforce_single_owner_profile` rejects insertion of a second profile row even if signup were accidentally enabled.
3. **Private Storage Bucket**: `broker-statements` (`public = false`, 10 MB max per file) enforces folder-level RLS `(storage.foldername(name))[1] = auth.uid()::text`. Files are accessed only via short-lived authenticated signed URLs (`300s`).
