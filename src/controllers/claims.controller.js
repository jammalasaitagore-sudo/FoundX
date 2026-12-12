import { supabaseAdmin } from '../config/supabase.js';
import { ApiError, asyncHandler } from '../utils/ApiError.js';
import { notify } from '../utils/notify.js';

const CLAIM_SELECT = `
  id, item_id, claimant_id, message, proof_description, contact_info, status,
  review_note, reviewed_at, created_at, updated_at,
  item:items (id, title, listing_type, status, image_url, location, user_id),
  claimant:profiles!claims_claimant_id_fkey (id, full_name, roll_number, department)
`;

async function loadClaim(id) {
  const { data, error } = await supabaseAdmin.from('claims').select(CLAIM_SELECT).eq('id', id).maybeSingle();
  if (error) {
    if (error.code === '22P02') throw ApiError.badRequest('Claim id must be a valid UUID.');
    throw new ApiError(500, error.message, 'claim_query_failed');
  }
  if (!data) throw ApiError.notFound('Claim not found.');
  return data;
}

/** POST /api/items/:id/claims */
export const createClaim = asyncHandler(async (req, res) => {
  const itemId = req.params.id;

  const { data: item, error } = await supabaseAdmin
    .from('items')
    .select('id, user_id, title, status, listing_type')
    .eq('id', itemId)
    .maybeSingle();

  if (error) throw new ApiError(500, error.message, 'item_query_failed');
  if (!item) throw ApiError.notFound('Item not found.');

  if (item.user_id === req.user.id) {
    throw ApiError.badRequest('This is your own listing, you cannot claim it.');
  }
  if (item.status !== 'open') {
    throw ApiError.badRequest(`This item is "${item.status}" and no longer accepts claims.`);
  }

  // A withdrawn or rejected claim leaves its row behind, and the table has a
  // unique (item_id, claimant_id) constraint, so inserting again would fail.
  // Reviving that row keeps the constraint intact and lets a student re-claim.
  const { data: existing } = await supabaseAdmin
    .from('claims')
    .select('id, status')
    .eq('item_id', item.id)
    .eq('claimant_id', req.user.id)
    .maybeSingle();

  if (existing && !['cancelled', 'rejected'].includes(existing.status)) {
    throw ApiError.conflict('You have already submitted a claim for this item.');
  }

  const claimFields = {
    message: req.body.message,
    proof_description: req.body.proof_description ?? null,
    contact_info: req.body.contact_info ?? null,
    status: 'pending',
    review_note: null,
    reviewed_by: null,
    reviewed_at: null,
  };

  const write = existing
    ? supabaseAdmin.from('claims').update(claimFields).eq('id', existing.id)
    : supabaseAdmin.from('claims').insert({ item_id: item.id, claimant_id: req.user.id, ...claimFields });

  const { data: claim, error: insertError } = await write
    .select('id, item_id, claimant_id, message, status, created_at')
    .single();

  if (insertError) {
    if (insertError.code === '23505') {
      throw ApiError.conflict('You have already submitted a claim for this item.');
    }
    throw new ApiError(400, insertError.message, 'claim_create_failed');
  }

  await notify({
    user_id: item.user_id,
    type: 'claim_received',
    title: 'New claim on your listing',
    body: `${req.user.profile?.full_name ?? 'A student'} claimed "${item.title}". Review it from your dashboard.`,
    link: `/item.html?id=${item.id}`,
  });

  res.status(201).json({
    success: true,
    message: 'Claim submitted. The owner has been notified.',
    data: { claim },
  });
});

/** GET /api/claims/mine - claims I submitted */
export const listMyClaims = asyncHandler(async (req, res) => {
  const { status, page, limit } = req.query;

  let query = supabaseAdmin
    .from('claims')
    .select(CLAIM_SELECT, { count: 'exact' })
    .eq('claimant_id', req.user.id)
    .order('created_at', { ascending: false });

  if (status) query = query.eq('status', status);

  const from = (page - 1) * limit;
  const { data, error, count } = await query.range(from, from + limit - 1);
  if (error) throw new ApiError(500, error.message, 'claim_query_failed');

  res.json({
    success: true,
    data: {
      claims: data ?? [],
      pagination: { page, limit, total: count ?? 0, total_pages: Math.max(1, Math.ceil((count ?? 0) / limit)) },
    },
  });
});

/** GET /api/claims/received - claims raised against my listings */
export const listReceivedClaims = asyncHandler(async (req, res) => {
  const { status, page, limit } = req.query;

  const { data: myItems, error: itemError } = await supabaseAdmin
    .from('items')
    .select('id')
    .eq('user_id', req.user.id);

  if (itemError) throw new ApiError(500, itemError.message, 'item_query_failed');

  if (!myItems?.length) {
    return res.json({
      success: true,
      data: { claims: [], pagination: { page, limit, total: 0, total_pages: 1 } },
    });
  }

  let query = supabaseAdmin
    .from('claims')
    .select(CLAIM_SELECT, { count: 'exact' })
    .in('item_id', myItems.map((item) => item.id))
    .order('created_at', { ascending: false });

  if (status) query = query.eq('status', status);

  const from = (page - 1) * limit;
  const { data, error, count } = await query.range(from, from + limit - 1);
  if (error) throw new ApiError(500, error.message, 'claim_query_failed');

  res.json({
    success: true,
    data: {
      claims: data ?? [],
      pagination: { page, limit, total: count ?? 0, total_pages: Math.max(1, Math.ceil((count ?? 0) / limit)) },
    },
  });
});

/** GET /api/claims/:id */
export const getClaim = asyncHandler(async (req, res) => {
  const claim = await loadClaim(req.params.id);

  const isClaimant = claim.claimant_id === req.user.id;
  const isOwner = claim.item?.user_id === req.user.id;
  const isAdmin = req.user.role === 'admin';

  if (!isClaimant && !isOwner && !isAdmin) {
    throw ApiError.forbidden('You can only view your own claims or claims on your listings.');
  }

  res.json({ success: true, data: { claim } });
});

/** GET /api/claims - admin only, every claim */
export const listAllClaims = asyncHandler(async (req, res) => {
  const { status, item_id: itemId, page, limit } = req.query;

  let query = supabaseAdmin
    .from('claims')
    .select(CLAIM_SELECT, { count: 'exact' })
    .order('created_at', { ascending: false });

  if (status) query = query.eq('status', status);
  if (itemId) query = query.eq('item_id', itemId);

  const from = (page - 1) * limit;
  const { data, error, count } = await query.range(from, from + limit - 1);
  if (error) throw new ApiError(500, error.message, 'claim_query_failed');

  res.json({
    success: true,
    data: {
      claims: data ?? [],
      pagination: { page, limit, total: count ?? 0, total_pages: Math.max(1, Math.ceil((count ?? 0) / limit)) },
    },
  });
});

/**
 * PATCH /api/claims/:id/status
 * Only the owner of the item (or an admin) can approve or reject.
 * Approving moves the item to "claimed" and closes the other pending claims.
 */
export const reviewClaim = asyncHandler(async (req, res) => {
  const claim = await loadClaim(req.params.id);
  const isOwner = claim.item?.user_id === req.user.id;
  const isAdmin = req.user.role === 'admin';

  if (!isOwner && !isAdmin) {
    throw ApiError.forbidden('Only the owner of the listing can review claims on it.');
  }
  if (claim.status !== 'pending') {
    throw ApiError.badRequest(`This claim is already "${claim.status}".`);
  }

  const { status: nextStatus, review_note: reviewNote } = req.body;

  const { data: updatedClaim, error } = await supabaseAdmin
    .from('claims')
    .update({
      status: nextStatus,
      review_note: reviewNote ?? null,
      reviewed_by: req.user.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', claim.id)
    .eq('status', 'pending') // conditional: a concurrent request cannot double-review
    .select('id')
    .maybeSingle();

  if (error) throw new ApiError(400, error.message, 'claim_update_failed');
  if (!updatedClaim) {
    throw ApiError.conflict('This claim was already reviewed by someone else.');
  }

  const notifications = [
    {
      user_id: claim.claimant_id,
      type: nextStatus === 'approved' ? 'claim_approved' : 'claim_rejected',
      title: nextStatus === 'approved' ? 'Your claim was approved' : 'Your claim was rejected',
      body:
        nextStatus === 'approved'
          ? `You can now collect "${claim.item?.title}". The owner has been told to expect you.`
          : `The owner rejected your claim for "${claim.item?.title}".${reviewNote ? ' Note: ' + reviewNote : ''}`,
      link: `/item.html?id=${claim.item_id}`,
    },
  ];

  if (nextStatus === 'approved') {
    // The item is spoken for: move it to "claimed" if it is still open.
    if (claim.item?.status === 'open') {
      const { error: itemError } = await supabaseAdmin
        .from('items')
        .update({ status: 'claimed' })
        .eq('id', claim.item_id);
      if (itemError) {
        console.warn('[FoundX] Could not move item to claimed:', itemError.message);
      }
    }

    // Close the competing pending claims so nobody waits forever.
    const { data: others } = await supabaseAdmin
      .from('claims')
      .select('id, claimant_id')
      .eq('item_id', claim.item_id)
      .eq('status', 'pending')
      .neq('id', claim.id);

    if (others?.length) {
      const { error: bulkError } = await supabaseAdmin
        .from('claims')
        .update({
          status: 'rejected',
          review_note: 'Another claim was approved for this item.',
          reviewed_by: req.user.id,
          reviewed_at: new Date().toISOString(),
        })
        .in('id', others.map((row) => row.id));

      if (bulkError) {
        console.warn('[FoundX] Could not reject competing claims:', bulkError.message);
      }
      others.forEach((row) => {
        notifications.push({
          user_id: row.claimant_id,
          type: 'claim_rejected',
          title: 'Your claim was rejected',
          body: `Another claim was approved for "${claim.item?.title}".`,
          link: `/item.html?id=${claim.item_id}`,
        });
      });
    }
  }

  await notify(notifications);

  const updated = await loadClaim(claim.id);
  res.json({
    success: true,
    message: nextStatus === 'approved' ? 'Claim approved.' : 'Claim rejected.',
    data: { claim: updated, notifications_sent: notifications.length },
  });
});

/** DELETE /api/claims/:id - the claimant withdraws a pending claim */
export const withdrawClaim = asyncHandler(async (req, res) => {
  const claim = await loadClaim(req.params.id);

  if (claim.claimant_id !== req.user.id && req.user.role !== 'admin') {
    throw ApiError.forbidden('You can only withdraw your own claim.');
  }
  if (claim.status !== 'pending') {
    throw ApiError.badRequest(`This claim is already "${claim.status}" and cannot be withdrawn.`);
  }

  const { error } = await supabaseAdmin
    .from('claims')
    .update({ status: 'cancelled', reviewed_at: new Date().toISOString() })
    .eq('id', claim.id);

  if (error) throw new ApiError(400, error.message, 'claim_update_failed');

  if (claim.item?.user_id) {
    await notify({
      user_id: claim.item.user_id,
      type: 'system',
      title: 'A claim was withdrawn',
      body: `A student withdrew their claim on "${claim.item?.title}".`,
      link: `/item.html?id=${claim.item_id}`,
    });
  }

  res.json({ success: true, message: 'Claim withdrawn.', data: { id: claim.id } });
});

/** GET /api/items/:id/claims - owner or admin sees all claims on one item */
export const listClaimsForItem = asyncHandler(async (req, res) => {
  const { data: item, error } = await supabaseAdmin
    .from('items')
    .select('id, user_id')
    .eq('id', req.params.id)
    .maybeSingle();

  if (error) throw new ApiError(500, error.message, 'item_query_failed');
  if (!item) throw ApiError.notFound('Item not found.');
  if (item.user_id !== req.user.id && req.user.role !== 'admin') {
    throw ApiError.forbidden('Only the owner of the listing can see its claims.');
  }

  const { data, error: claimError } = await supabaseAdmin
    .from('claims')
    .select(CLAIM_SELECT)
    .eq('item_id', item.id)
    .order('created_at', { ascending: false });

  if (claimError) throw new ApiError(500, claimError.message, 'claim_query_failed');

  res.json({ success: true, data: { claims: data ?? [] } });
});
