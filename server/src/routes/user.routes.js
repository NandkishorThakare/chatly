import { Router } from 'express';
import * as users from '../controllers/user.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { uploadLimiter } from '../middleware/rateLimit.js';
import { upload } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import {
  changePasswordSchema,
  deleteAccountSchema,
  searchUsersQuerySchema,
  updateProfileSchema,
  updateSettingsSchema,
  userIdParamSchema,
} from '../validation/schemas.js';

const router = Router();
router.use(requireAuth);

router.get('/search', validate(searchUsersQuerySchema), users.searchUsers);
router.get('/me', users.getMe);
router.patch('/me', validate(updateProfileSchema), users.updateMe);
router.patch('/me/password', validate(changePasswordSchema), users.changePassword);
router.patch('/me/settings', validate(updateSettingsSchema), users.updateSettings);
router.post('/me/avatar', uploadLimiter, upload.single('file'), users.uploadAvatar);
router.delete('/me', validate(deleteAccountSchema), users.deleteMe);

router.get('/blocked', users.getBlockedUsers);
router.post('/:id/block', validate(userIdParamSchema), users.blockUser);
router.delete('/:id/block', validate(userIdParamSchema), users.unblockUser);
router.get('/:id', validate(userIdParamSchema), users.getUserProfile);

export default router;
