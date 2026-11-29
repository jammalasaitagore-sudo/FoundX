import { Router } from 'express';
import { z } from 'zod';
import { adminSetItemStatus, getStats, listUsers } from '../controllers/admin.controller.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { ITEM_STATUSES } from '../config/constants.js';

const router = Router();

router.use(requireAuth, requireAdmin);

router.get('/stats', getStats);
router.get('/users', listUsers);
router.patch(
  '/items/:id/status',
  validate(z.object({ id: z.string().uuid('Item id must be a valid UUID.') }), 'params'),
  validate(z.object({ status: z.enum(ITEM_STATUSES) })),
  adminSetItemStatus,
);

export default router;
