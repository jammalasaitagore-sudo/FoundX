import { Router } from 'express';
import { z } from 'zod';
import { adminSetItemStatus, getStats, listUsers } from '../controllers/admin.controller.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { ITEM_STATUSES } from '../config/constants.js';

const router = Router();

router.use(requireAuth, requireAdmin);

router.get('/stats', getStats);
router.get(
  '/users',
  validate(
    z.object({
      q: z.string().trim().max(80).optional(),
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(50).default(20),
    }),
    'query',
  ),
  listUsers,
);
router.patch(
  '/items/:id/status',
  validate(z.object({ id: z.string().uuid('Item id must be a valid UUID.') }), 'params'),
  validate(z.object({ status: z.enum(ITEM_STATUSES) })),
  adminSetItemStatus,
);

export default router;
