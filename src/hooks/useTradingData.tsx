import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  computePositionsFromTrades,
  computeTradeMetrics,
  type ComputedPosition,
  type ComputedTrade,
} from '../engine/executions';
import { fetchDocumentsAndMappings } from '../services/documentsService';
import { fetchJournalEntries } from '../services/journalService';
import { fetchAllSettingsData } from '../services/settingsService';
import { fetchTradesAndTransactions } from '../services/tradesService';
import { fetchWatchlistsAndItems } from '../services/watchlistService';
import type {
  Broker,
  DailyJournalEntry,
  DocumentTradeMapping,
  Profile,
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
import { useAuth } from './useAuth';
import { useTheme } from './useTheme';
import { getSupabaseClient } from '../lib/supabase';

interface TradingDataContextValue {
  loading: boolean;
  error: string | null;
  refreshAll: () => Promise<void>;
  profile: Profile | null;
  userSettings: UserSettings | null;
  riskSettings: RiskSettings | null;
  brokers: Broker[];
  strategies: TradingStrategy[];
  stockPrices: StockPrice[];
  trades: Trade[];
  transactions: TradeTransaction[];
  computedTrades: ComputedTrade[];
  positions: ComputedPosition[];
  documents: TradeDocument[];
  documentMappings: DocumentTradeMapping[];
  journalEntries: DailyJournalEntry[];
  watchlists: Watchlist[];
  watchlistItems: WatchlistItem[];
}

const TradingDataContext = createContext<TradingDataContextValue | null>(null);

export function TradingDataProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { setTheme } = useTheme();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [userSettings, setUserSettings] = useState<UserSettings | null>(null);
  const [riskSettings, setRiskSettings] = useState<RiskSettings | null>(null);
  const [brokers, setBrokers] = useState<Broker[]>([]);
  const [strategies, setStrategies] = useState<TradingStrategy[]>([]);
  const [stockPrices, setStockPrices] = useState<StockPrice[]>([]);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [transactions, setTransactions] = useState<TradeTransaction[]>([]);
  const [documents, setDocuments] = useState<TradeDocument[]>([]);
  const [documentMappings, setDocumentMappings] = useState<DocumentTradeMapping[]>([]);
  const [journalEntries, setJournalEntries] = useState<DailyJournalEntry[]>([]);
  const [watchlists, setWatchlists] = useState<Watchlist[]>([]);
  const [watchlistItems, setWatchlistItems] = useState<WatchlistItem[]>([]);

  const refreshAll = useCallback(async () => {
    if (!user?.id) {
      setLoading(false);
      return;
    }
    const { data: sessionData } = await getSupabaseClient().auth.getSession();
    if (!sessionData.session?.access_token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [settingsBundle, tradesBundle, docsBundle, journalList, watchlistBundle] =
        await Promise.all([
          fetchAllSettingsData(user.id),
          fetchTradesAndTransactions(user.id),
          fetchDocumentsAndMappings(user.id),
          fetchJournalEntries(user.id),
          fetchWatchlistsAndItems(user.id),
        ]);

      setProfile(settingsBundle.profile);
      setUserSettings(settingsBundle.userSettings);
      if (settingsBundle.userSettings?.theme) {
        setTheme(settingsBundle.userSettings.theme);
      }
      setRiskSettings(settingsBundle.riskSettings);
      setBrokers(settingsBundle.brokers);
      setStrategies(settingsBundle.strategies);
      setStockPrices(settingsBundle.stockPrices);
      setTrades(tradesBundle.trades);
      setTransactions(tradesBundle.transactions);
      setDocuments(docsBundle.documents);
      setDocumentMappings(docsBundle.mappings);
      setJournalEntries(journalList);
      setWatchlists(watchlistBundle.watchlists);
      setWatchlistItems(watchlistBundle.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load trading records.');
    } finally {
      setLoading(false);
    }
  }, [user?.id, setTheme]);

  useEffect(() => {
    if (user?.id) {
      void refreshAll();
    } else {
      setLoading(false);
    }
  }, [user?.id, refreshAll]);

  const priceMap = useMemo(() => {
    const map = new Map<string, StockPrice>();
    for (const sp of stockPrices) {
      map.set(`${sp.exchange}:${sp.symbol.toUpperCase()}`, sp);
    }
    return map;
  }, [stockPrices]);

  const computedTrades = useMemo(() => {
    const txnByTrade = new Map<string, TradeTransaction[]>();
    for (const tx of transactions) {
      const list = txnByTrade.get(tx.trade_id) ?? [];
      list.push(tx);
      txnByTrade.set(tx.trade_id, list);
    }
    return trades.map((trade) => {
      const txns = txnByTrade.get(trade.id) ?? [];
      const sp = priceMap.get(`${trade.exchange}:${trade.symbol.toUpperCase()}`) ?? null;
      return computeTradeMetrics(trade, txns, sp);
    });
  }, [trades, transactions, priceMap]);

  const positions = useMemo(
    () => computePositionsFromTrades(computedTrades, priceMap),
    [computedTrades, priceMap],
  );

  return (
    <TradingDataContext.Provider
      value={{
        loading,
        error,
        refreshAll,
        profile,
        userSettings,
        riskSettings,
        brokers,
        strategies,
        stockPrices,
        trades,
        transactions,
        computedTrades,
        positions,
        documents,
        documentMappings,
        journalEntries,
        watchlists,
        watchlistItems,
      }}
    >
      {children}
    </TradingDataContext.Provider>
  );
}

export function useTradingData(): TradingDataContextValue {
  const ctx = useContext(TradingDataContext);
  if (!ctx) throw new Error('useTradingData must be used within TradingDataProvider');
  return ctx;
}
