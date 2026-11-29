import { supabaseAdmin } from '../config/supabase.js';
import { ApiError, asyncHandler } from '../utils/ApiError.js';

/**
 * PostgREST caps a response at 1000 rows, so charts built from one select
 * would silently stop counting after that. This pages through everything.
 */
async function fetchAll(table, columns) {
  const pageSize = 1000;
  const rows = [];

  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabaseAdmin
      .from(table)
      .select(columns)
      .range(from, from + pageSize - 1);

    if (error) throw new ApiError(500, error.message, 'stats_query_failed');
    if (!data?.length) break;

    rows.push(...data);
    if (data.length < pageSize) break;
  }

  return rows;
}

/** GET /api/admin/stats - everything the admin dashboard charts need. */
export const getStats = asyncHandler(async (_req, res) => {
  const [
    { data: totals, error: totalsError },
    allItems,
    allClaims,
    { data: categories },
  ] = await Promise.all([
    supabaseAdmin.from('admin_stats').select('*').single(),
    fetchAll('items', 'id, listing_type, status, category_id, campus_building, created_at'),
    fetchAll('claims', 'id, status, created_at'),
    supabaseAdmin.from('categories').select('id, name'),
  ]);

  if (totalsError) throw new ApiError(500, totalsError.message, 'stats_query_failed');

  const categoryNames = new Map((categories ?? []).map((c) => [c.id, c.name]));

  const countBy = (rows, keyFn) => {
    const map = new Map();
    rows.forEach((row) => {
      const key = keyFn(row);
      if (key === null || key === undefined) return;
      map.set(key, (map.get(key) ?? 0) + 1);
    });
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  };

  const byCategory = countBy(allItems, (item) => categoryNames.get(item.category_id) ?? 'Uncategorised')
    .map(([name, count]) => ({ name, count }));

  const byBuilding = countBy(allItems, (item) => item.campus_building ?? 'Not specified')
    .slice(0, 8)
    .map(([name, count]) => ({ name, count }));

  const byStatus = countBy(allItems, (item) => item.status).map(([status, count]) => ({ status, count }));
  const claimsByStatus = countBy(allClaims, (claim) => claim.status).map(([status, count]) => ({ status, count }));

  // New items per day for the last 7 days.
  const days = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = new Date();
    date.setDate(date.getDate() - offset);
    const key = date.toISOString().slice(0, 10);
    days.push({ date: key, count: allItems.filter((item) => item.created_at?.slice(0, 10) === key).length });
  }

  const totalItems = totals.total_items ?? allItems.length;
  const resolvedItems = totals.resolved_items ?? 0;

  res.json({
    success: true,
    data: {
      totals: {
        ...totals,
        resolution_rate: totalItems ? Math.round((resolvedItems / totalItems) * 100) : 0,
      },
      by_category: byCategory,
      by_building: byBuilding,
      by_status: byStatus,
      claims_by_status: claimsByStatus,
      last_7_days: days,
    },
  });
});

/** GET /api/admin/users */
export const listUsers = asyncHandler(async (req, res) => {
  const page = Number(req.query.page ?? 1);
  const limit = Math.min(Number(req.query.limit ?? 20), 50);
  const search = (req.query.q ?? '').toString().trim();

  let query = supabaseAdmin
    .from('profiles')
    .select('id, full_name, email, roll_number, department, role, created_at', { count: 'exact' })
    .order('created_at', { ascending: false });

  if (search) {
    const term = search.replace(/[%,()*\\]/g, ' ').trim();
    query = query.or(`full_name.ilike.%${term}%,email.ilike.%${term}%,roll_number.ilike.%${term}%`);
  }

  const from = (page - 1) * limit;
  const { data, error, count } = await query.range(from, from + limit - 1);
  if (error) throw new ApiError(500, error.message, 'users_query_failed');

  res.json({
    success: true,
    data: {
      users: data ?? [],
      pagination: { page, limit, total: count ?? 0, total_pages: Math.max(1, Math.ceil((count ?? 0) / limit)) },
    },
  });
});

/**
 * PATCH /api/admin/items/:id/status
 * Admins are not bound by the owner-facing transition rules - they can move an
 * item to any state, which is how moderation actually works.
 */
export const adminSetItemStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;

  const { data, error } = await supabaseAdmin
    .from('items')
    .update({ status })
    .eq('id', req.params.id)
    .select('id, title, status, updated_at')
    .maybeSingle();

  if (error) {
    if (error.code === '22P02') throw ApiError.badRequest('Item id must be a valid UUID.');
    throw new ApiError(400, error.message, 'status_update_failed');
  }
  if (!data) throw ApiError.notFound('Item not found.');

  res.json({ success: true, message: `Item status set to "${status}".`, data: { item: data } });
});
