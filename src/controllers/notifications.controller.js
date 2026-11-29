import { supabaseAdmin } from '../config/supabase.js';
import { ApiError, asyncHandler } from '../utils/ApiError.js';

/** GET /api/notifications */
export const listNotifications = asyncHandler(async (req, res) => {
  const { unread_only: unreadOnly, page, limit } = req.query;

  let query = supabaseAdmin
    .from('notifications')
    .select('id, type, title, body, link, is_read, created_at', { count: 'exact' })
    .eq('user_id', req.user.id)
    .order('created_at', { ascending: false });

  if (unreadOnly) query = query.eq('is_read', false);

  const from = (page - 1) * limit;
  const { data, error, count } = await query.range(from, from + limit - 1);
  if (error) throw new ApiError(500, error.message, 'notification_query_failed');

  const { count: unread } = await supabaseAdmin
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', req.user.id)
    .eq('is_read', false);

  res.json({
    success: true,
    data: {
      notifications: data ?? [],
      unread_count: unread ?? 0,
      pagination: { page, limit, total: count ?? 0, total_pages: Math.max(1, Math.ceil((count ?? 0) / limit)) },
    },
  });
});

/** GET /api/notifications/unread-count - for the navbar badge */
export const unreadCount = asyncHandler(async (req, res) => {
  const { count, error } = await supabaseAdmin
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', req.user.id)
    .eq('is_read', false);

  if (error) throw new ApiError(500, error.message, 'notification_query_failed');
  res.json({ success: true, data: { unread_count: count ?? 0 } });
});

/** PATCH /api/notifications/:id/read */
export const markRead = asyncHandler(async (req, res) => {
  const { data, error } = await supabaseAdmin
    .from('notifications')
    .update({ is_read: true })
    .eq('id', req.params.id)
    .eq('user_id', req.user.id)
    .select('id, is_read')
    .maybeSingle();

  if (error) {
    if (error.code === '22P02') throw ApiError.badRequest('Notification id must be a valid UUID.');
    throw new ApiError(400, error.message, 'notification_update_failed');
  }
  if (!data) throw ApiError.notFound('Notification not found.');

  res.json({ success: true, message: 'Marked as read.', data: { notification: data } });
});

/** POST /api/notifications/read-all */
export const markAllRead = asyncHandler(async (req, res) => {
  const { data, error } = await supabaseAdmin
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', req.user.id)
    .eq('is_read', false)
    .select('id');

  if (error) throw new ApiError(400, error.message, 'notification_update_failed');

  res.json({ success: true, message: 'All notifications marked as read.', data: { updated: data?.length ?? 0 } });
});
