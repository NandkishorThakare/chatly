import { Router } from 'express';
import * as conversations from '../controllers/conversation.controller.js';
import * as messages from '../controllers/message.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { messageLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import {
  addMembersSchema,
  conversationIdParamSchema,
  conversationSettingsSchema,
  createConversationSchema,
  createMessageSchema,
  memberParamSchema,
  memberRoleSchema,
  messagesQuerySchema,
  updateConversationSchema,
} from '../validation/schemas.js';

const router = Router();
router.use(requireAuth);

router.get('/', conversations.listConversations);
router.post('/', validate(createConversationSchema), conversations.createConversation);

router.get('/:id', validate(conversationIdParamSchema), conversations.getConversation);
router.patch('/:id', validate(updateConversationSchema), conversations.updateConversation);
router.patch('/:id/settings', validate(conversationSettingsSchema), conversations.updateConversationSettings);

router.post('/:id/members', validate(addMembersSchema), conversations.addMembers);
router.delete('/:id/members/:userId', validate(memberParamSchema), conversations.removeMember);
router.patch('/:id/members/:userId', validate(memberRoleSchema), conversations.updateMemberRole);
router.post('/:id/leave', validate(conversationIdParamSchema), conversations.leaveGroup);

// Messages nested under a conversation
router.get('/:id/messages', validate(messagesQuerySchema), messages.getMessages);
router.post('/:id/messages', messageLimiter, validate(createMessageSchema), messages.postMessage);

export default router;
