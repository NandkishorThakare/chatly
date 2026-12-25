import { Router } from 'express';
import * as reports from '../controllers/report.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { reportSchema } from '../validation/schemas.js';

const router = Router();

router.post('/', requireAuth, validate(reportSchema), reports.createReport);

export default router;
