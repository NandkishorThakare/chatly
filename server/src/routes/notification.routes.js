import { Router } from 'express';
import * as notifications from '../controllers/notification.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { notificationIdParamSchema, paginationQuerySchema } from '../validation/schemas.js';

const router = Router();
router.use(requireAuth);

router.get('/', validate(paginationQuerySchema), notifications.listNotifications);
router.post('/read-all', notifications.markAllNotificationsRead);
router.patch('/:id/read', validate(notificationIdParamSchema), notifications.markNotificationRead);
router.delete('/:id', validate(notificationIdParamSchema), notifications.deleteNotification);

export default router;
