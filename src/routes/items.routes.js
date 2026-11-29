import { Router } from 'express';
import {
  getItem,
  listItems,
  listItemsQuerySchema,
  listMyItems,
  myItemsQuerySchema,
} from '../controllers/items.controller.js';
import {
  createItem,
  deleteItem,
  replaceItemImage,
  updateItem,
  updateItemStatus,
} from '../controllers/items.write.controller.js';
import { itemClaimsRouter } from './claims.routes.js';
import { requireAuth } from '../middleware/auth.js';
import { singleImage } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import {
  createItemSchema,
  idParamSchema,
  updateItemSchema,
  updateStatusSchema,
} from '../utils/item.schema.js';

const router = Router();

// Public reads
router.get('/', validate(listItemsQuerySchema, 'query'), listItems);
router.get('/mine', requireAuth, validate(myItemsQuerySchema, 'query'), listMyItems);
router.get('/:id', validate(idParamSchema, 'params'), getItem);

// Claims raised against a specific item (Phase 3)
router.use('/:id/claims', itemClaimsRouter);

// Protected writes - singleImage parses multipart/form-data (optional photo)
// and lets plain JSON bodies through untouched.
router.post('/', requireAuth, singleImage, validate(createItemSchema), createItem);
router.patch('/:id', requireAuth, validate(idParamSchema, 'params'), validate(updateItemSchema), updateItem);
router.patch(
  '/:id/status',
  requireAuth,
  validate(idParamSchema, 'params'),
  validate(updateStatusSchema),
  updateItemStatus,
);
router.put('/:id/image', requireAuth, validate(idParamSchema, 'params'), singleImage, replaceItemImage);
router.delete('/:id', requireAuth, validate(idParamSchema, 'params'), deleteItem);

export default router;
