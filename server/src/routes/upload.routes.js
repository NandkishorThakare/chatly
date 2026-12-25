import { Router } from 'express';
import * as uploads from '../controllers/upload.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { uploadLimiter } from '../middleware/rateLimit.js';
import { upload } from '../middleware/upload.js';

const router = Router();

router.post('/', requireAuth, uploadLimiter, upload.single('file'), uploads.uploadFile);

export default router;
