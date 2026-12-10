import { getSupabaseClient } from '../lib/supabase';
import type { Watchlist, WatchlistItem } from '../types/domain';

function normalizeItem(row: Record<string, unknown>): WatchlistItem {
  return {
    ...(row as unknown as WatchlistItem),
    planned_entry: row.planned_entry !== null ? Number(row.planned_entry) : null,
    planned_target: row.planned_target !== null ? Number(row.planned_target) : null,
    planned_stop_loss: row.planned_stop_loss !== null ? Number(row.planned_stop_loss) : null,
  };
}

export async function fetchWatchlistsAndItems(userId: string): Promise<{
  watchlists: Watchlist[];
  items: WatchlistItem[];
}> {
  const supabase = getSupabaseClient();
  const [listsRes, itemsRes] = await Promise.all([
    supabase.from('watchlists').select('*').eq('user_id', userId).order('created_at'),
    supabase
      .from('watchlist_items')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
  ]);
  if (listsRes.error) throw new Error(listsRes.error.message);
  if (itemsRes.error) throw new Error(itemsRes.error.message);
  return {
    watchlists: (listsRes.data ?? []) as Watchlist[],
    items: (itemsRes.data ?? []).map(normalizeItem),
  };
}

export async function createWatchlist(
  userId: string,
  name: string,
  description?: string,
): Promise<Watchlist> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('watchlists')
    .insert({ user_id: userId, name: name.trim(), description: description ?? null })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as Watchlist;
}

export async function deleteWatchlist(userId: string, id: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from('watchlists').delete().eq('id', id).eq('user_id', userId);
  if (error) throw new Error(error.message);
}

export type UpsertWatchlistItemInput = Omit<
  WatchlistItem,
  'id' | 'user_id' | 'created_at' | 'updated_at'
>;

export async function upsertWatchlistItem(
  userId: string,
  payload: UpsertWatchlistItemInput,
  id?: string,
): Promise<WatchlistItem> {
  const supabase = getSupabaseClient();
  const cleanPayload = {
    ...payload,
    symbol: payload.symbol.toUpperCase().trim(),
  };
  if (id) {
    const { data, error } = await supabase
      .from('watchlist_items')
      .update(cleanPayload)
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return normalizeItem(data);
  }
  const { data, error } = await supabase
    .from('watchlist_items')
    .insert({ user_id: userId, ...cleanPayload })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return normalizeItem(data);
}

export async function deleteWatchlistItem(userId: string, id: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('watchlist_items')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
}
