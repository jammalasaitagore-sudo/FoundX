import { Router } from 'express';
import {
  listNotifications,
  markAllRead,
  markRead,
  unreadCount,
} from '../controllers/notifications.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParamSchema, listNotificationsQuerySchema } from '../utils/claim.schema.js';

const router = Router();

router.use(requireAuth);

router.get('/', validate(listNotificationsQuerySchema, 'query'), listNotifications);
router.get('/unread-count', unreadCount);
router.post('/read-all', markAllRead);
router.patch('/:id/read', validate(idParamSchema, 'params'), markRead);

export default router;
