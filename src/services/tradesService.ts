import { computeTradeMetrics } from '../engine/executions';
import { getSupabaseClient } from '../lib/supabase';
import type { Trade, TradeTransaction } from '../types/domain';
import { logAuditEvent } from './auditService';

function normalizeTrade(row: Record<string, unknown>): Trade {
  return {
    ...(row as unknown as Trade),
    stop_loss: row.stop_loss !== null ? Number(row.stop_loss) : null,
    target_price: row.target_price !== null ? Number(row.target_price) : null,
    risk_amount: row.risk_amount !== null ? Number(row.risk_amount) : null,
  };
}

function normalizeTxn(row: Record<string, unknown>): TradeTransaction {
  return {
    ...(row as unknown as TradeTransaction),
    quantity: Number(row.quantity),
    execution_price: Number(row.execution_price),
    brokerage: Number(row.brokerage ?? 0),
    stt: Number(row.stt ?? 0),
    exchange_charges: Number(row.exchange_charges ?? 0),
    gst: Number(row.gst ?? 0),
    sebi_charges: Number(row.sebi_charges ?? 0),
    stamp_duty: Number(row.stamp_duty ?? 0),
    other_charges: Number(row.other_charges ?? 0),
    total_charges: Number(row.total_charges ?? 0),
  };
}

export async function fetchTradesAndTransactions(userId: string): Promise<{
  trades: Trade[];
  transactions: TradeTransaction[];
}> {
  const supabase = getSupabaseClient();
  const [tradesRes, txnsRes] = await Promise.all([
    supabase
      .from('trades')
      .select('*')
      .eq('user_id', userId)
      .order('trade_date', { ascending: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('trade_transactions')
      .select('*')
      .eq('user_id', userId)
      .order('transaction_time', { ascending: true }),
  ]);

  if (tradesRes.error) throw new Error(tradesRes.error.message);
  if (txnsRes.error) throw new Error(txnsRes.error.message);

  return {
    trades: (tradesRes.data ?? []).map(normalizeTrade),
    transactions: (txnsRes.data ?? []).map(normalizeTxn),
  };
}

export function generateNextTradeCode(existingTrades: Trade[]): string {
  let maxNum = 0;
  for (const t of existingTrades) {
    const match = /^TRD-(\d+)$/i.exec(t.trade_code);
    if (match) {
      const n = Number(match[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return `TRD-${String(maxNum + 1).padStart(4, '0')}`;
}

export type CreateTradeInput = Omit<
  Trade,
  'id' | 'user_id' | 'trade_code' | 'market_segment' | 'currency' | 'status' | 'created_at' | 'updated_at'
> & {
  trade_code?: string;
};

export type CreateExecutionInput = Omit<
  TradeTransaction,
  'id' | 'user_id' | 'trade_id' | 'total_charges' | 'created_at' | 'updated_at'
>;

export async function createTradeWithInitialExecutions(
  userId: string,
  tradeInput: CreateTradeInput,
  executions: CreateExecutionInput[],
  existingTrades: Trade[],
): Promise<{ trade: Trade; transactions: TradeTransaction[] }> {
  const supabase = getSupabaseClient();
  const tradeCode = tradeInput.trade_code || generateNextTradeCode(existingTrades);

  const { data: tradeRow, error: tradeError } = await supabase
    .from('trades')
    .insert({
      user_id: userId,
      trade_code: tradeCode,
      market_segment: 'EQUITY',
      currency: 'INR',
      status: 'OPEN',
      ...tradeInput,
      symbol: tradeInput.symbol.toUpperCase().trim(),
    })
    .select()
    .single();

  if (tradeError) throw new Error(tradeError.message);
  const createdTrade = normalizeTrade(tradeRow);

  let createdTxns: TradeTransaction[] = [];
  if (executions.length > 0) {
    const rows = executions.map((ex) => ({
      user_id: userId,
      trade_id: createdTrade.id,
      broker_id: ex.broker_id ?? createdTrade.broker_id,
      transaction_time: ex.transaction_time,
      symbol: ex.symbol.toUpperCase().trim(),
      exchange: ex.exchange,
      transaction_type: ex.transaction_type,
      quantity: ex.quantity,
      execution_price: ex.execution_price,
      brokerage: ex.brokerage,
      stt: ex.stt,
      exchange_charges: ex.exchange_charges,
      gst: ex.gst,
      sebi_charges: ex.sebi_charges,
      stamp_duty: ex.stamp_duty,
      other_charges: ex.other_charges,
      transaction_ref: ex.transaction_ref || null,
      source: ex.source,
      notes: ex.notes || null,
    }));

    const { data: txnRows, error: txnError } = await supabase
      .from('trade_transactions')
      .insert(rows)
      .select();

    if (txnError) {
      // Roll back trade if initial execution insert fails
      await supabase.from('trades').delete().eq('id', createdTrade.id);
      throw new Error(txnError.message);
    }
    createdTxns = (txnRows ?? []).map(normalizeTxn);
  }

  const finalTrade = await syncTradeDerivedMetadata(userId, createdTrade, createdTxns);
  await logAuditEvent(userId, 'trade', finalTrade.id, 'CREATE', {
    trade_code: finalTrade.trade_code,
    symbol: finalTrade.symbol,
    executions_count: createdTxns.length,
  });

  return { trade: finalTrade, transactions: createdTxns };
}

export async function updateTrade(
  userId: string,
  tradeId: string,
  updates: Partial<CreateTradeInput>,
): Promise<Trade> {
  const supabase = getSupabaseClient();
  const payload = {
    ...updates,
    ...(updates.symbol ? { symbol: updates.symbol.toUpperCase().trim() } : {}),
  };
  const { data, error } = await supabase
    .from('trades')
    .update(payload)
    .eq('id', tradeId)
    .eq('user_id', userId)
    .select()
    .single();
  if (error) throw new Error(error.message);
  await logAuditEvent(userId, 'trade', tradeId, 'UPDATE', payload);
  return normalizeTrade(data);
}

export async function deleteTrade(userId: string, tradeId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from('trades').delete().eq('id', tradeId).eq('user_id', userId);
  if (error) throw new Error(error.message);
  await logAuditEvent(userId, 'trade', tradeId, 'DELETE');
}

export async function addExecutionToTrade(
  userId: string,
  trade: Trade,
  existingTxns: TradeTransaction[],
  execution: CreateExecutionInput,
): Promise<{ execution: TradeTransaction; updatedTrade: Trade }> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('trade_transactions')
    .insert({
      user_id: userId,
      trade_id: trade.id,
      broker_id: execution.broker_id ?? trade.broker_id,
      transaction_time: execution.transaction_time,
      symbol: execution.symbol.toUpperCase().trim(),
      exchange: execution.exchange,
      transaction_type: execution.transaction_type,
      quantity: execution.quantity,
      execution_price: execution.execution_price,
      brokerage: execution.brokerage,
      stt: execution.stt,
      exchange_charges: execution.exchange_charges,
      gst: execution.gst,
      sebi_charges: execution.sebi_charges,
      stamp_duty: execution.stamp_duty,
      other_charges: execution.other_charges,
      transaction_ref: execution.transaction_ref || null,
      source: execution.source,
      notes: execution.notes || null,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  const created = normalizeTxn(data);
  const updatedTrade = await syncTradeDerivedMetadata(userId, trade, [...existingTxns, created]);
  await logAuditEvent(userId, 'trade_transaction', created.id, 'CREATE', {
    trade_id: trade.id,
    type: created.transaction_type,
    qty: created.quantity,
    price: created.execution_price,
  });
  return { execution: created, updatedTrade };
}

export async function updateExecution(
  userId: string,
  trade: Trade,
  allTradeTxns: TradeTransaction[],
  txnId: string,
  updates: Partial<CreateExecutionInput>,
): Promise<{ execution: TradeTransaction; updatedTrade: Trade }> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('trade_transactions')
    .update({
      ...updates,
      ...(updates.symbol ? { symbol: updates.symbol.toUpperCase().trim() } : {}),
    })
    .eq('id', txnId)
    .eq('user_id', userId)
    .select()
    .single();
  if (error) throw new Error(error.message);
  const updatedTxn = normalizeTxn(data);
  const nextList = allTradeTxns.map((t) => (t.id === txnId ? updatedTxn : t));
  const updatedTrade = await syncTradeDerivedMetadata(userId, trade, nextList);
  return { execution: updatedTxn, updatedTrade };
}

export async function deleteExecution(
  userId: string,
  trade: Trade,
  allTradeTxns: TradeTransaction[],
  txnId: string,
): Promise<Trade> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('trade_transactions')
    .delete()
    .eq('id', txnId)
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
  const remaining = allTradeTxns.filter((t) => t.id !== txnId);
  const updatedTrade = await syncTradeDerivedMetadata(userId, trade, remaining);
  await logAuditEvent(userId, 'trade_transaction', txnId, 'DELETE', { trade_id: trade.id });
  return updatedTrade;
}

async function syncTradeDerivedMetadata(
  userId: string,
  trade: Trade,
  txns: TradeTransaction[],
): Promise<Trade> {
  const computed = computeTradeMetrics(trade, txns);
  const nextEntry = computed.firstExecutionAt ?? trade.entry_date;
  const nextExit = computed.derivedStatus === 'CLOSED' ? computed.lastExitAt : null;

  if (
    computed.derivedStatus === trade.status &&
    nextEntry === trade.entry_date &&
    nextExit === trade.exit_date
  ) {
    return trade;
  }

  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('trades')
    .update({
      status: computed.derivedStatus,
      entry_date: nextEntry,
      exit_date: nextExit,
    })
    .eq('id', trade.id)
    .eq('user_id', userId)
    .select()
    .single();

  if (error) throw new Error(error.message);
  return normalizeTrade(data);
}
