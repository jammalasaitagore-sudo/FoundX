import { supabaseAdmin } from '../config/supabase.js';

/**
 * Inserts one or more in-app notifications. Notification failures must never
 * break the request that triggered them, so errors are logged and swallowed.
 */
export async function notify(rows) {
  const list = Array.isArray(rows) ? rows : [rows];
  const payload = list
    .filter((row) => row && row.user_id)
    .map((row) => ({
      user_id: row.user_id,
      type: row.type ?? 'system',
      title: row.title,
      body: row.body ?? null,
      link: row.link ?? null,
    }));

  if (payload.length === 0) return 0;

  const { error } = await supabaseAdmin.from('notifications').insert(payload);
  if (error) {
    console.warn('[FoundX] Could not insert notifications:', error.message);
    return 0;
  }
  return payload.length;
}
