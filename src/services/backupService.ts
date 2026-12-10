import { z } from 'zod';
import { getSupabaseClient } from '../lib/supabase';
import type {
  Broker,
  DailyJournalEntry,
  DocumentTradeMapping,
  RiskSettings,
  StockPrice,
  Trade,
  TradeDocument,
  TradeTransaction,
  TradingStrategy,
  UserSettings,
  Watchlist,
  WatchlistItem,
} from '../types/domain';
import { triggerBlobDownload } from './reportExportService';

export interface JournalBackupPayload {
  schemaVersion: 1;
  exportedAt: string;
  currency: 'INR';
  data: {
    brokers: Broker[];
    strategies: TradingStrategy[];
    trades: Trade[];
    trade_transactions: TradeTransaction[];
    stock_prices: StockPrice[];
    daily_journal: DailyJournalEntry[];
    watchlists: Watchlist[];
    watchlist_items: WatchlistItem[];
    risk_settings: RiskSettings | null;
    user_settings: UserSettings | null;
    trade_documents_metadata: TradeDocument[];
    document_trade_mappings: DocumentTradeMapping[];
  };
}

const backupSchema = z.object({
  schemaVersion: z.literal(1),
  exportedAt: z.string(),
  currency: z.string().optional(),
  data: z.object({
    brokers: z.array(z.record(z.string(), z.unknown())).default([]),
    strategies: z.array(z.record(z.string(), z.unknown())).default([]),
    trades: z.array(z.record(z.string(), z.unknown())).default([]),
    trade_transactions: z.array(z.record(z.string(), z.unknown())).default([]),
    stock_prices: z.array(z.record(z.string(), z.unknown())).default([]),
    daily_journal: z.array(z.record(z.string(), z.unknown())).default([]),
    watchlists: z.array(z.record(z.string(), z.unknown())).default([]),
    watchlist_items: z.array(z.record(z.string(), z.unknown())).default([]),
    risk_settings: z.record(z.string(), z.unknown()).nullable().optional(),
    user_settings: z.record(z.string(), z.unknown()).nullable().optional(),
    trade_documents_metadata: z.array(z.record(z.string(), z.unknown())).default([]),
    document_trade_mappings: z.array(z.record(z.string(), z.unknown())).default([]),
  }),
});

export function downloadFullJsonBackup(payload: JournalBackupPayload): void {
  const json = JSON.stringify(payload, null, 2);
  const datePart = new Date().toISOString().slice(0, 10);
  triggerBlobDownload(
    new Blob([json], { type: 'application/json;charset=utf-8;' }),
    `equityledger-backup-${datePart}.json`,
  );
}

export function validateBackupFileText(rawJson: string): JournalBackupPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Invalid JSON file. Could not parse backup.');
  }
  const result = backupSchema.safeParse(parsed);
  if (!result.success) {
    throw new Error(`Invalid backup format: ${result.error.issues[0]?.message ?? 'unknown error'}`);
  }
  return result.data as unknown as JournalBackupPayload;
}

/**
 * Restores a validated backup into the current owner's account.
 * Duplicate-safe: uses upsert on IDs / ignoreDuplicates so existing records are not silently corrupted.
 */
export async function restoreBackupForOwner(
  userId: string,
  backup: JournalBackupPayload,
  mode: 'MERGE_SKIP_EXISTING' | 'OVERWRITE_MATCHING',
): Promise<{ restoredCounts: Record<string, number> }> {
  const supabase = getSupabaseClient();
  const ignoreDuplicates = mode === 'MERGE_SKIP_EXISTING';

  const rebindUser = <T extends Record<string, unknown>>(rows: T[]) =>
    rows.map((r) => ({ ...r, user_id: userId }));

  const counts: Record<string, number> = {};

  if (backup.data.brokers.length) {
    const { error } = await supabase
      .from('brokers')
      .upsert(rebindUser(backup.data.brokers as unknown as Record<string, unknown>[]), {
        onConflict: 'id',
        ignoreDuplicates,
      });
    if (error) throw new Error(`Brokers restore error: ${error.message}`);
    counts.brokers = backup.data.brokers.length;
  }

  if (backup.data.strategies.length) {
    const { error } = await supabase
      .from('trading_strategies')
      .upsert(rebindUser(backup.data.strategies as unknown as Record<string, unknown>[]), {
        onConflict: 'id',
        ignoreDuplicates,
      });
    if (error) throw new Error(`Strategies restore error: ${error.message}`);
    counts.strategies = backup.data.strategies.length;
  }

  if (backup.data.trades.length) {
    const { error } = await supabase
      .from('trades')
      .upsert(rebindUser(backup.data.trades as unknown as Record<string, unknown>[]), {
        onConflict: 'id',
        ignoreDuplicates,
      });
    if (error) throw new Error(`Trades restore error: ${error.message}`);
    counts.trades = backup.data.trades.length;
  }

  if (backup.data.trade_transactions.length) {
    const cleanTxns = backup.data.trade_transactions.map((tx) => {
      const copy = { ...tx, user_id: userId } as Record<string, unknown>;
      delete copy.total_charges; // generated column in Postgres
      return copy;
    });
    const { error } = await supabase
      .from('trade_transactions')
      .upsert(cleanTxns, { onConflict: 'id', ignoreDuplicates });
    if (error) throw new Error(`Transactions restore error: ${error.message}`);
    counts.trade_transactions = cleanTxns.length;
  }

  if (backup.data.stock_prices.length) {
    const { error } = await supabase
      .from('stock_prices')
      .upsert(rebindUser(backup.data.stock_prices as unknown as Record<string, unknown>[]), {
        onConflict: 'id',
        ignoreDuplicates,
      });
    if (error) throw new Error(`Stock prices restore error: ${error.message}`);
    counts.stock_prices = backup.data.stock_prices.length;
  }

  if (backup.data.daily_journal.length) {
    const { error } = await supabase
      .from('daily_journal')
      .upsert(rebindUser(backup.data.daily_journal as unknown as Record<string, unknown>[]), {
        onConflict: 'id',
        ignoreDuplicates,
      });
    if (error) throw new Error(`Journal restore error: ${error.message}`);
    counts.daily_journal = backup.data.daily_journal.length;
  }

  if (backup.data.watchlists.length) {
    const { error } = await supabase
      .from('watchlists')
      .upsert(rebindUser(backup.data.watchlists as unknown as Record<string, unknown>[]), {
        onConflict: 'id',
        ignoreDuplicates,
      });
    if (error) throw new Error(`Watchlists restore error: ${error.message}`);
    counts.watchlists = backup.data.watchlists.length;
  }

  if (backup.data.watchlist_items.length) {
    const { error } = await supabase
      .from('watchlist_items')
      .upsert(rebindUser(backup.data.watchlist_items as unknown as Record<string, unknown>[]), {
        onConflict: 'id',
        ignoreDuplicates,
      });
    if (error) throw new Error(`Watchlist items restore error: ${error.message}`);
    counts.watchlist_items = backup.data.watchlist_items.length;
  }

  if (backup.data.risk_settings && mode === 'OVERWRITE_MATCHING') {
    const { error } = await supabase
      .from('risk_settings')
      .upsert({ ...backup.data.risk_settings, user_id: userId }, { onConflict: 'user_id' });
    if (error) throw new Error(`Risk settings restore error: ${error.message}`);
  }

  if (backup.data.user_settings && mode === 'OVERWRITE_MATCHING') {
    const { error } = await supabase
      .from('user_settings')
      .upsert({ ...backup.data.user_settings, user_id: userId }, { onConflict: 'user_id' });
    if (error) throw new Error(`User settings restore error: ${error.message}`);
  }

  return { restoredCounts: counts };
}
