import { getSupabaseClient } from '../lib/supabase';

export async function logAuditEvent(
  userId: string,
  entityType: string,
  entityId: string | null,
  action: string,
  details: Record<string, unknown> = {},
): Promise<void> {
  try {
    const supabase = getSupabaseClient();
    await supabase.from('audit_logs').insert({
      user_id: userId,
      entity_type: entityType,
      entity_id: entityId,
      action,
      details,
    });
  } catch {
    // Non-blocking audit trail
  }
}
