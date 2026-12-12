import { z } from 'zod';
import { CAMPUS_BUILDINGS, ITEM_STATUSES, LISTING_TYPES } from '../config/constants.js';

const today = () => new Date().toISOString().slice(0, 10);
const oneYearAgo = () => new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

const dateField = z
  .string({ error: 'Date is required (YYYY-MM-DD).' })
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format.')
  .refine((value) => value <= today(), 'The date cannot be in the future.')
  .refine((value) => value >= oneYearAgo(), 'The date cannot be more than a year ago.');

const title = z
  .string({ error: 'Title is required.' })
  .trim()
  .min(3, 'Title must be at least 3 characters.')
  .max(120);
const description = z
  .string({ error: 'Description is required.' })
  .trim()
  .min(10, 'Description must be at least 10 characters.')
  .max(2000);
const location = z
  .string({ error: 'Location is required.' })
  .trim()
  .min(2, 'Location is required.')
  .max(120);

const building = z
  .string()
  .trim()
  .max(80)
  .refine((value) => !value || CAMPUS_BUILDINGS.includes(value), {
    message: 'Choose a campus building from the list.',
  });

const contact = z.string().trim().max(160).optional();

export const idParamSchema = z.object({
  id: z.string().uuid('Item id must be a valid UUID.'),
});

export const createItemSchema = z
  .object({
    title,
    description,
    listing_type: z.enum(LISTING_TYPES, {
      error: 'listing_type must be "lost" or "found".',
    }),
    category_id: z.coerce.number().int().positive().optional(),
    category: z.string().trim().max(60).optional(),
    location,
    campus_building: building.optional(),
    event_date: dateField,
    contact_info: contact,
  })
  .refine((value) => value.category_id || value.category, {
    message: 'Send either category_id or category (slug).',
    path: ['category_id'],
  });

export const updateItemSchema = z
  .object({
    title: title.optional(),
    description: description.optional(),
    listing_type: z.enum(LISTING_TYPES).optional(),
    category_id: z.coerce.number().int().positive().optional(),
    category: z.string().trim().max(60).optional(),
    location: location.optional(),
    campus_building: building.optional(),
    event_date: dateField.optional(),
    contact_info: contact,
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Provide at least one field to update.',
  });

export const updateStatusSchema = z.object({
  status: z.enum(ITEM_STATUSES, {
    error: `status must be one of: ${ITEM_STATUSES.join(', ')}.`,
  }),
  note: z.string().trim().max(300).optional(),
});

/** open -> claimed/resolved/archived, and sensible reversals. */
export const STATUS_TRANSITIONS = {
  open: ['claimed', 'resolved', 'archived'],
  claimed: ['open', 'resolved', 'archived'],
  resolved: ['open', 'archived'],
  archived: ['open'],
};

/** Resolves a category slug to its id; throws nothing, returns null when unknown. */
export async function resolveCategoryId(supabase, { category_id, category }) {
  if (category_id) {
    // A wrong id would otherwise fail on the foreign key and surface as a 500.
    const { data } = await supabase.from('categories').select('id').eq('id', category_id).maybeSingle();
    return data?.id ?? null;
  }
  if (!category) return null;

  const { data } = await supabase.from('categories').select('id').eq('slug', category).maybeSingle();
  return data?.id ?? null;
}
