import { DEFAULT_INDIA_CHARGE_RATES } from '../constants/market';
import { getSupabaseClient } from '../lib/supabase';
import type {
  Broker,
  Exchange,
  Profile,
  RiskSettings,
  StockPrice,
  TradingStrategy,
  UserSettings,
} from '../types/domain';
import { logAuditEvent } from './auditService';

/**
 * Ensures initial owner configuration rows exist on first login.
 * Never inserts fake trades or fabricated financial records.
 */
export async function ensureOwnerDefaults(userId: string, email: string): Promise<void> {
  const supabase = getSupabaseClient();

  const [profileRes, userSettingsRes, riskSettingsRes, watchlistRes] = await Promise.all([
    supabase.from('profiles').select('id').eq('id', userId).maybeSingle(),
    supabase.from('user_settings').select('id').eq('user_id', userId).maybeSingle(),
    supabase.from('risk_settings').select('id').eq('user_id', userId).maybeSingle(),
    supabase.from('watchlists').select('id').eq('user_id', userId).limit(1),
  ]);

  if (!profileRes.data) {
    await supabase.from('profiles').upsert({
      id: userId,
      email,
      full_name: email.split('@')[0] || 'Trader',
      timezone: 'Asia/Kolkata',
      default_currency: 'INR',
    });
  }

  if (!userSettingsRes.data) {
    await supabase.from('user_settings').upsert({
      user_id: userId,
      default_exchange: 'NSE',
      default_trading_style: 'SWING',
      fy_start_month: 4,
      theme: 'dark',
      currency_format: 'en-IN',
      date_format: 'DD MMM YYYY',
    });
  }

  if (!riskSettingsRes.data) {
    await supabase.from('risk_settings').upsert({
      user_id: userId,
      total_trading_capital: 500000,
      max_risk_per_trade_pct: 1.0,
      max_risk_per_trade_amt: 5000,
      max_daily_loss_amt: 5000,
      max_monthly_loss_amt: 25000,
      max_open_exposure_pct: 80,
      preferred_rr_ratio: 2.0,
    });
  }

  if (!watchlistRes.data || watchlistRes.data.length === 0) {
    await supabase.from('watchlists').insert({
      user_id: userId,
      name: 'Primary Watchlist',
      description: 'Default Indian equity watchlist',
      is_default: true,
    });
  }
}

export async function fetchAllSettingsData(userId: string): Promise<{
  profile: Profile | null;
  userSettings: UserSettings | null;
  riskSettings: RiskSettings | null;
  brokers: Broker[];
  strategies: TradingStrategy[];
  stockPrices: StockPrice[];
}> {
  const supabase = getSupabaseClient();
  const [profileRes, userRes, riskRes, brokersRes, stratRes, priceRes] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    supabase.from('user_settings').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('risk_settings').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('brokers').select('*').eq('user_id', userId).order('name'),
    supabase.from('trading_strategies').select('*').eq('user_id', userId).order('name'),
    supabase.from('stock_prices').select('*').eq('user_id', userId).order('symbol'),
  ]);

  if (brokersRes.error) throw new Error(brokersRes.error.message);
  if (stratRes.error) throw new Error(stratRes.error.message);
  if (priceRes.error) throw new Error(priceRes.error.message);

  return {
    profile: (profileRes.data as Profile | null) ?? null,
    userSettings: (userRes.data as UserSettings | null) ?? null,
    riskSettings: (riskRes.data as RiskSettings | null) ?? null,
    brokers: (brokersRes.data ?? []).map(normalizeBroker),
    strategies: (stratRes.data ?? []).map((s) => ({
      ...s,
      target_rr: s.target_rr !== null ? Number(s.target_rr) : null,
    })) as TradingStrategy[],
    stockPrices: (priceRes.data ?? []).map((p) => ({
      ...p,
      current_price: Number(p.current_price),
    })) as StockPrice[],
  };
}

function normalizeBroker(row: Record<string, unknown>): Broker {
  return {
    ...(row as unknown as Broker),
    brokerage_value: Number(row.brokerage_value ?? 0),
    brokerage_max: row.brokerage_max !== null ? Number(row.brokerage_max) : null,
    stt_intraday_sell_pct: Number(row.stt_intraday_sell_pct ?? 0),
    stt_delivery_pct: Number(row.stt_delivery_pct ?? 0),
    exchange_txn_nse_pct: Number(row.exchange_txn_nse_pct ?? 0),
    exchange_txn_bse_pct: Number(row.exchange_txn_bse_pct ?? 0),
    sebi_charges_pct: Number(row.sebi_charges_pct ?? 0),
    gst_pct: Number(row.gst_pct ?? 18),
    stamp_duty_delivery_pct: Number(row.stamp_duty_delivery_pct ?? 0),
    stamp_duty_intraday_pct: Number(row.stamp_duty_intraday_pct ?? 0),
    dp_charge_per_sell: Number(row.dp_charge_per_sell ?? 0),
  };
}

export async function updateProfile(
  userId: string,
  payload: Partial<Pick<Profile, 'full_name' | 'timezone' | 'default_currency'>>,
): Promise<Profile> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('profiles')
    .update(payload)
    .eq('id', userId)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as Profile;
}

export async function updateUserSettings(
  userId: string,
  payload: Partial<Omit<UserSettings, 'id' | 'user_id' | 'created_at' | 'updated_at'>>,
): Promise<UserSettings> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('user_settings')
    .upsert({ user_id: userId, ...payload }, { onConflict: 'user_id' })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as UserSettings;
}

export async function updateRiskSettings(
  userId: string,
  payload: Omit<RiskSettings, 'id' | 'user_id' | 'created_at' | 'updated_at'>,
): Promise<RiskSettings> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('risk_settings')
    .upsert({ user_id: userId, ...payload }, { onConflict: 'user_id' })
    .select()
    .single();
  if (error) throw new Error(error.message);
  await logAuditEvent(userId, 'risk_settings', data.id, 'UPDATE', payload);
  return data as RiskSettings;
}

export async function upsertBroker(
  userId: string,
  payload: Omit<Broker, 'id' | 'user_id' | 'created_at' | 'updated_at'>,
  id?: string,
): Promise<Broker> {
  const supabase = getSupabaseClient();
  if (payload.is_default) {
    await supabase.from('brokers').update({ is_default: false }).eq('user_id', userId);
  }
  if (id) {
    const { data, error } = await supabase
      .from('brokers')
      .update(payload)
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return normalizeBroker(data);
  }
  const { data, error } = await supabase
    .from('brokers')
    .insert({ user_id: userId, ...payload })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return normalizeBroker(data);
}

export async function createDefaultZerodhaLikeBroker(userId: string, name: string, code: string): Promise<Broker> {
  return upsertBroker(userId, {
    name,
    code,
    brokerage_type: DEFAULT_INDIA_CHARGE_RATES.brokerage_type,
    brokerage_value: DEFAULT_INDIA_CHARGE_RATES.brokerage_value,
    brokerage_max: DEFAULT_INDIA_CHARGE_RATES.brokerage_max,
    stt_intraday_sell_pct: DEFAULT_INDIA_CHARGE_RATES.stt_intraday_sell_pct,
    stt_delivery_pct: DEFAULT_INDIA_CHARGE_RATES.stt_delivery_pct,
    exchange_txn_nse_pct: DEFAULT_INDIA_CHARGE_RATES.exchange_txn_nse_pct,
    exchange_txn_bse_pct: DEFAULT_INDIA_CHARGE_RATES.exchange_txn_bse_pct,
    sebi_charges_pct: DEFAULT_INDIA_CHARGE_RATES.sebi_charges_pct,
    gst_pct: DEFAULT_INDIA_CHARGE_RATES.gst_pct,
    stamp_duty_delivery_pct: DEFAULT_INDIA_CHARGE_RATES.stamp_duty_delivery_pct,
    stamp_duty_intraday_pct: DEFAULT_INDIA_CHARGE_RATES.stamp_duty_intraday_pct,
    dp_charge_per_sell: DEFAULT_INDIA_CHARGE_RATES.dp_charge_per_sell,
    charge_rates_effective_from: DEFAULT_INDIA_CHARGE_RATES.effectiveFrom,
    notes: 'Standard Indian equity discount broker profile',
    is_default: true,
  });
}

export async function deleteBroker(userId: string, id: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from('brokers').delete().eq('id', id).eq('user_id', userId);
  if (error) throw new Error(error.message);
}

export async function upsertStrategy(
  userId: string,
  payload: Omit<TradingStrategy, 'id' | 'user_id' | 'created_at' | 'updated_at'>,
  id?: string,
): Promise<TradingStrategy> {
  const supabase = getSupabaseClient();
  if (id) {
    const { data, error } = await supabase
      .from('trading_strategies')
      .update(payload)
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data as TradingStrategy;
  }
  const { data, error } = await supabase
    .from('trading_strategies')
    .insert({ user_id: userId, ...payload })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as TradingStrategy;
}

export async function deleteStrategy(userId: string, id: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('trading_strategies')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
}

export async function upsertStockPrice(
  userId: string,
  symbol: string,
  exchange: Exchange,
  currentPrice: number,
  notes?: string,
): Promise<StockPrice> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('stock_prices')
    .upsert(
      {
        user_id: userId,
        symbol: symbol.toUpperCase().trim(),
        exchange,
        current_price: currentPrice,
        price_updated_at: new Date().toISOString(),
        source: 'MANUAL',
        notes: notes ?? null,
      },
      { onConflict: 'user_id,symbol,exchange' },
    )
    .select()
    .single();
  if (error) throw new Error(error.message);
  return { ...data, current_price: Number(data.current_price) } as StockPrice;
}
