import { Router } from 'express';
import * as messages from '../controllers/message.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  editMessageSchema,
  forwardSchema,
  messageIdParamSchema,
  reactionSchema,
  searchMessagesQuerySchema,
} from '../validation/schemas.js';

const router = Router();
router.use(requireAuth);

router.get('/search', validate(searchMessagesQuerySchema), messages.search);
router.patch('/:id', validate(editMessageSchema), messages.patchMessage);
router.delete('/:id', validate(messageIdParamSchema), messages.removeMessage);
router.post('/:id/reactions', validate(reactionSchema), messages.reactToMessage);
router.post('/:id/forward', validate(forwardSchema), messages.forwardMessages);

export default router;
