import { Router } from 'express';
import * as admin from '../controllers/admin.controller.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  adminReportsQuerySchema,
  adminUpdateReportSchema,
  adminUpdateUserSchema,
  adminUsersQuerySchema,
  userIdParamSchema,
} from '../validation/schemas.js';

const router = Router();
router.use(requireAuth, requireAdmin);

router.get('/stats', admin.getStats);
router.get('/users', validate(adminUsersQuerySchema), admin.listUsers);
router.patch('/users/:id', validate(adminUpdateUserSchema), admin.updateUser);
router.get('/reports', validate(adminReportsQuerySchema), admin.listReports);
router.patch('/reports/:id', validate(adminUpdateReportSchema), admin.updateReport);

export default router;
