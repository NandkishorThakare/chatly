import {
  createMessage,
  deleteMessage,
  editMessage,
  forwardMessage,
  listMessages,
  searchMessages,
  toggleReaction,
} from '../services/message.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getMessages = asyncHandler(async (req, res) => {
  const result = await listMessages(req.user, req.valid.params.id, req.valid.query);
  res.json(result);
});

export const postMessage = asyncHandler(async (req, res) => {
  const message = await createMessage({
    userId: req.user._id,
    conversationId: req.valid.params.id,
    input: req.valid.body,
  });
  res.status(201).json({ message });
});

export const patchMessage = asyncHandler(async (req, res) => {
  const message = await editMessage(req.user, req.valid.params.id, req.valid.body.content);
  res.json({ message });
});

export const removeMessage = asyncHandler(async (req, res) => {
  const message = await deleteMessage(req.user, req.valid.params.id);
  res.json({ message, deleted: true });
});

export const reactToMessage = asyncHandler(async (req, res) => {
  const message = await toggleReaction(req.user, req.valid.params.id, req.valid.body.emoji);
  res.json({ message });
});

export const forwardMessages = asyncHandler(async (req, res) => {
  const messages = await forwardMessage(req.user, req.valid.params.id, req.valid.body.conversationIds);
  res.status(201).json({ messages, message: 'Message forwarded' });
});

export const search = asyncHandler(async (req, res) => {
  const messages = await searchMessages(req.user, req.valid.query);
  res.json({ messages });
});
