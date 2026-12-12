import { supabaseAdmin } from '../config/supabase.js';
import { ApiError, asyncHandler } from '../utils/ApiError.js';
import { ITEM_SELECT, ITEM_WRITE_SELECT } from '../utils/queries.js';
import { deleteItemImage, uploadItemImage } from '../utils/storage.js';
import { findPossibleDuplicates, notifyDuplicateOwners } from '../utils/duplicates.js';
import { resolveCategoryId, STATUS_TRANSITIONS } from '../utils/item.schema.js';

/** Loads an item and decides whether the caller may modify it. */
async function loadItemForWrite(id, user) {
  const { data, error } = await supabaseAdmin
    .from('items')
    .select(`${ITEM_WRITE_SELECT}`)
    .eq('id', id)
    .maybeSingle();

  if (error) {
    // A malformed uuid arrives as a Postgres error rather than "not found".
    if (error.code === '22P02') throw ApiError.badRequest('Item id must be a valid UUID.');
    throw new ApiError(500, error.message, 'item_query_failed');
  }
  if (!data) throw ApiError.notFound('Item not found.');

  return { item: data, isOwner: data.user_id === user.id, isAdmin: user.role === 'admin' };
}

function assertCanModify({ isOwner, isAdmin }) {
  if (!isOwner && !isAdmin) {
    throw ApiError.forbidden('Only the person who posted this item (or an admin) can change it.');
  }
}

async function fetchFullItem(id) {
  const { data, error } = await supabaseAdmin.from('items').select(ITEM_SELECT).eq('id', id).single();
  if (error) throw new ApiError(500, error.message, 'item_query_failed');
  return data;
}

/** POST /api/items */
export const createItem = asyncHandler(async (req, res) => {
  const payload = req.body;

  const categoryId = await resolveCategoryId(supabaseAdmin, payload);
  if (!categoryId) {
    throw ApiError.badRequest(
      `Unknown category "${payload.category ?? payload.category_id}". Call GET /api/meta/categories for the list.`,
    );
  }

  const imageUrl = req.file
    ? await uploadItemImage({ userId: req.user.id, file: req.file })
    : null;

  /** Removes an uploaded photo when the row itself cannot be saved. */
  const discardImage = async () => {
    if (imageUrl) await deleteItemImage(imageUrl);
  };

  const { data: inserted, error } = await supabaseAdmin
    .from('items')
    .insert({
      user_id: req.user.id,
      category_id: categoryId,
      title: payload.title,
      description: payload.description,
      listing_type: payload.listing_type,
      location: payload.location,
      campus_building: payload.campus_building ?? null,
      event_date: payload.event_date,
      contact_info: payload.contact_info ?? null,
      image_url: imageUrl,
      status: 'open',
    })
    .select('id, title, listing_type, category_id, campus_building, user_id')
    .single();

  if (error) {
    await discardImage();
    throw new ApiError(400, error.message, 'item_create_failed');
  }

  const item = await fetchFullItem(inserted.id);

  // Custom feature: duplicate-item alerts.
  const possibleDuplicates = await findPossibleDuplicates({
    ...inserted,
    description: payload.description,
    location: payload.location,
  });
  const notified = await notifyDuplicateOwners(possibleDuplicates, inserted, req.user.id);

  res.status(201).json({
    success: true,
    message: possibleDuplicates.length
      ? `Item reported. ${possibleDuplicates.length} possible match(es) found.`
      : 'Item reported successfully.',
    data: {
      item,
      possible_duplicates: possibleDuplicates,
      notifications_sent: notified,
    },
  });
});

/** PATCH /api/items/:id */
export const updateItem = asyncHandler(async (req, res) => {
  const { item, isOwner, isAdmin } = await loadItemForWrite(req.params.id, req.user);
  assertCanModify({ isOwner, isAdmin });

  const payload = req.body;
  const patch = {};

  for (const field of ['title', 'description', 'listing_type', 'location', 'campus_building', 'event_date', 'contact_info']) {
    if (payload[field] !== undefined) patch[field] = payload[field];
  }

  if (payload.category_id !== undefined || payload.category !== undefined) {
    const categoryId = await resolveCategoryId(supabaseAdmin, payload);
    if (!categoryId) throw ApiError.badRequest('Unknown category.');
    patch.category_id = categoryId;
  }

  if (Object.keys(patch).length === 0) {
    throw ApiError.badRequest('Provide at least one field to update.');
  }

  const { error } = await supabaseAdmin.from('items').update(patch).eq('id', item.id);
  if (error) throw new ApiError(400, error.message, 'item_update_failed');

  const updated = await fetchFullItem(item.id);
  res.json({ success: true, message: 'Item updated.', data: { item: updated } });
});

/** PATCH /api/items/:id/status */
export const updateItemStatus = asyncHandler(async (req, res) => {
  const { item, isOwner, isAdmin } = await loadItemForWrite(req.params.id, req.user);
  assertCanModify({ isOwner, isAdmin });

  const { status: nextStatus } = req.body;
  if (nextStatus === item.status) {
    throw ApiError.badRequest(`Item is already "${nextStatus}".`);
  }

  const allowed = STATUS_TRANSITIONS[item.status] ?? [];
  if (!allowed.includes(nextStatus)) {
    throw ApiError.badRequest(
      `Cannot move an item from "${item.status}" to "${nextStatus}". Allowed: ${allowed.join(', ')}.`,
    );
  }

  const { error } = await supabaseAdmin.from('items').update({ status: nextStatus }).eq('id', item.id);
  if (error) throw new ApiError(400, error.message, 'status_update_failed');

  const updated = await fetchFullItem(item.id);
  res.json({
    success: true,
    message: `Status changed from "${item.status}" to "${nextStatus}".`,
    data: { item: updated },
  });
});

/** PUT /api/items/:id/image - replaces the photo, deletes the old one */
export const replaceItemImage = asyncHandler(async (req, res) => {
  const { item, isOwner, isAdmin } = await loadItemForWrite(req.params.id, req.user);
  assertCanModify({ isOwner, isAdmin });

  if (!req.file) throw ApiError.badRequest('Attach an image in the "image" field.');

  const imageUrl = await uploadItemImage({ userId: req.user.id, file: req.file });
  const { error } = await supabaseAdmin.from('items').update({ image_url: imageUrl }).eq('id', item.id);
  if (error) {
    await deleteItemImage(imageUrl);
    throw new ApiError(400, error.message, 'image_update_failed');
  }

  if (item.image_url) await deleteItemImage(item.image_url);

  const updated = await fetchFullItem(item.id);
  res.json({ success: true, message: 'Image updated.', data: { item: updated } });
});

/** DELETE /api/items/:id */
export const deleteItem = asyncHandler(async (req, res) => {
  const { item, isOwner, isAdmin } = await loadItemForWrite(req.params.id, req.user);
  assertCanModify({ isOwner, isAdmin });

  const { error } = await supabaseAdmin.from('items').delete().eq('id', item.id);
  if (error) throw new ApiError(400, error.message, 'item_delete_failed');

  if (item.image_url) await deleteItemImage(item.image_url);

  res.json({ success: true, message: 'Item deleted.', data: { id: item.id } });
});
