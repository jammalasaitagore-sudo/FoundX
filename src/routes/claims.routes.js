import { Router } from 'express';
import {
  createClaim,
  getClaim,
  listAllClaims,
  listClaimsForItem,
  listMyClaims,
  listReceivedClaims,
  reviewClaim,
  withdrawClaim,
} from '../controllers/claims.controller.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  createClaimSchema,
  idParamSchema,
  listClaimsQuerySchema,
  reviewClaimSchema,
} from '../utils/claim.schema.js';

const router = Router();

router.use(requireAuth);

router.get('/mine', validate(listClaimsQuerySchema, 'query'), listMyClaims);
router.get('/received', validate(listClaimsQuerySchema, 'query'), listReceivedClaims);
router.get('/', requireAdmin, validate(listClaimsQuerySchema, 'query'), listAllClaims);

router.get('/:id', validate(idParamSchema, 'params'), getClaim);
router.patch(
  '/:id/status',
  validate(idParamSchema, 'params'),
  validate(reviewClaimSchema),
  reviewClaim,
);
router.delete('/:id', validate(idParamSchema, 'params'), withdrawClaim);

/** Claims on a single item - mounted separately under /api/items/:id/claims */
export const itemClaimsRouter = Router({ mergeParams: true });
itemClaimsRouter.use(requireAuth);
itemClaimsRouter.post(
  '/',
  validate(idParamSchema, 'params'),
  validate(createClaimSchema),
  createClaim,
);
itemClaimsRouter.get('/', validate(idParamSchema, 'params'), listClaimsForItem);

export default router;
