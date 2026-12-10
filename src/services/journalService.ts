import { getSupabaseClient } from '../lib/supabase';
import type { DailyJournalEntry } from '../types/domain';

export async function fetchJournalEntries(userId: string): Promise<DailyJournalEntry[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('daily_journal')
    .select('*')
    .eq('user_id', userId)
    .order('journal_date', { ascending: false })
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as DailyJournalEntry[];
}

export type UpsertJournalInput = Omit<
  DailyJournalEntry,
  'id' | 'user_id' | 'created_at' | 'updated_at'
>;

export async function upsertJournalEntry(
  userId: string,
  payload: UpsertJournalInput,
  id?: string,
): Promise<DailyJournalEntry> {
  const supabase = getSupabaseClient();
  if (id) {
    const { data, error } = await supabase
      .from('daily_journal')
      .update(payload)
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data as DailyJournalEntry;
  }
  const { data, error } = await supabase
    .from('daily_journal')
    .insert({ user_id: userId, ...payload })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as DailyJournalEntry;
}

export async function deleteJournalEntry(userId: string, id: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('daily_journal')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
}
