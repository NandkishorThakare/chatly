import { Notification } from '../models/Notification.js';
import { getIO } from '../sockets/state.js';

export function serializeNotification(n) {
  const doc = typeof n.toObject === 'function' ? n.toObject() : n;
  return {
    _id: String(doc._id),
    type: doc.type,
    title: doc.title,
    message: doc.message,
    conversationId: doc.conversationId ? String(doc.conversationId) : null,
    messageId: doc.messageId ? String(doc.messageId) : null,
    actorId: doc.actorId ? String(doc.actorId) : null,
    isRead: Boolean(doc.isRead),
    createdAt: doc.createdAt,
  };
}

/** Persists a notification and pushes it to any open sockets of the user. */
export async function createNotification({ userId, type = 'system', title = 'Notification', message, conversationId = null, messageId = null, actorId = null }) {
  if (!userId || !message) return null;
  const notification = await Notification.create({
    userId,
    type,
    title: String(title).slice(0, 120),
    message: String(message).slice(0, 500),
    conversationId: conversationId || null,
    messageId: messageId || null,
    actorId: actorId || null,
  });
  getIO()?.to(`user:${userId}`).emit('notification:new', serializeNotification(notification));
  return notification;
}
