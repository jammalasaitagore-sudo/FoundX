import { Router } from 'express';
import adminRoutes from './admin.routes.js';
import authRoutes from './auth.routes.js';
import claimRoutes from './claims.routes.js';
import itemRoutes from './items.routes.js';
import metaRoutes from './meta.routes.js';
import notificationRoutes from './notifications.routes.js';

const router = Router();

router.use('/auth', authRoutes);
router.use('/items', itemRoutes);
router.use('/meta', metaRoutes);
router.use('/claims', claimRoutes);
router.use('/notifications', notificationRoutes);
router.use('/admin', adminRoutes);

/** Route index - handy during the viva demo. */
router.get('/', (_req, res) => {
  res.json({
    success: true,
    name: 'FoundX API',
    version: '1.5.0 (Phase 4.5)',
    endpoints: {
      health: 'GET /api/health',
      auth: {
        register: 'POST /api/auth/register',
        login: 'POST /api/auth/login',
        refresh: 'POST /api/auth/refresh',
        logout: 'POST /api/auth/logout',
        me: 'GET /api/auth/me',
        updateMe: 'PATCH /api/auth/me',
      },
      items: {
        list: 'GET /api/items?q=&category=&type=&status=&building=&sort=&page=&limit=',
        detail: 'GET /api/items/:id',
        create: 'POST /api/items (JSON or multipart, optional "image")',
        update: 'PATCH /api/items/:id',
        updateStatus: 'PATCH /api/items/:id/status',
        replaceImage: 'PUT /api/items/:id/image (multipart, field "image")',
        remove: 'DELETE /api/items/:id',
        claims: 'GET|POST /api/items/:id/claims',
        mine: 'GET /api/items/mine',
      },
      claims: {
        submit: 'POST /api/items/:id/claims',
        mine: 'GET /api/claims/mine',
        received: 'GET /api/claims/received',
        detail: 'GET /api/claims/:id',
        review: 'PATCH /api/claims/:id/status (approved|rejected)',
        withdraw: 'DELETE /api/claims/:id',
        all: 'GET /api/claims (admin)',
      },
      admin: {
        stats: 'GET /api/admin/stats',
        users: 'GET /api/admin/users',
        setStatus: 'PATCH /api/admin/items/:id/status',
      },
      notifications: {
        list: 'GET /api/notifications?unread_only=true',
        unreadCount: 'GET /api/notifications/unread-count',
        markRead: 'PATCH /api/notifications/:id/read',
        markAllRead: 'POST /api/notifications/read-all',
      },
      meta: {
        categories: 'GET /api/meta/categories',
        buildings: 'GET /api/meta/buildings',
        stats: 'GET /api/meta/stats',
      },
    },
  });
});

export default router;
