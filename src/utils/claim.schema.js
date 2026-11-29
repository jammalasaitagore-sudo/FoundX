import { z } from 'zod';
import { CLAIM_STATUSES } from '../config/constants.js';

export const idParamSchema = z.object({
  id: z.string().uuid('Must be a valid UUID.'),
});

export const createClaimSchema = z.object({
  message: z
    .string({ error: 'Message is required.' })
    .trim()
    .min(10, 'Describe the item in at least 10 characters so the owner can verify it.')
    .max(1000),
  proof_description: z.string().trim().max(500).optional(),
  contact_info: z.string().trim().max(160).optional(),
});

export const reviewClaimSchema = z.object({
  status: z.enum(['approved', 'rejected'], {
    error: 'status must be "approved" or "rejected".',
  }),
  review_note: z.string().trim().max(300).optional(),
});

export const listClaimsQuerySchema = z.object({
  status: z.enum(CLAIM_STATUSES).optional(),
  item_id: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const listNotificationsQuerySchema = z.object({
  unread_only: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => value === 'true'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
