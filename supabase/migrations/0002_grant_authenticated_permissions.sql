-- ============================================================================
-- 0002: Explicit Least-Privilege Grants for Authenticated Role (Zero Anon Access)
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
