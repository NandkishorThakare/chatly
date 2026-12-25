import crypto from 'node:crypto';
import { Conversation } from '../models/Conversation.js';
import { Message } from '../models/Message.js';
import { User } from '../models/User.js';
import { getIO, presence } from '../sockets/state.js';
import { ApiError, badRequest, forbidden, notFound } from '../utils/ApiError.js';
import { createNotification } from './notification.service.js';

const MESSAGE_POPULATE = [
  { path: 'senderId', select: 'fullName username profilePicture' },
  {
    path: 'replyTo',
    select: 'content messageType attachment senderId deletedAt',
    populate: { path: 'senderId', select: 'fullName username' },
  },
];

const truncate = (text = '', max = 140) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** Converts a (populated) message document into the API shape. */
export function serializeMessage(msg) {
  if (!msg) return null;
  const m = typeof msg.toObject === 'function' ? msg.toObject() : msg;

  const sender =
    m.senderId && m.senderId._id
      ? {
          _id: String(m.senderId._id),
          fullName: m.senderId.fullName || 'Unknown user',
          username: m.senderId.username || 'unknown',
          profilePicture: m.senderId.profilePicture || '',
        }
      : { _id: String(m.senderId || ''), fullName: 'Unknown user', username: 'unknown', profilePicture: '' };

  let replyTo = null;
  if (m.replyTo) {
    const r = m.replyTo;
    if (r._id) {
      const rs = r.senderId && r.senderId._id ? { _id: String(r.senderId._id), fullName: r.senderId.fullName, username: r.senderId.username } : null;
      replyTo = {
        _id: String(r._id),
        content: r.deletedAt ? '' : r.content || '',
        messageType: r.messageType || 'text',
        attachmentName: r.attachment?.name || '',
        sender: rs,
        deleted: Boolean(r.deletedAt),
      };
    } else {
      replyTo = { _id: String(r), content: '', messageType: 'text', attachmentName: '', sender: null, deleted: true };
    }
  }

  return {
    _id: String(m._id),
    conversationId: String(m.conversationId),
    senderId: sender,
    messageType: m.messageType || 'text',
    content: m.content || '',
    attachmentUrl: m.attachmentUrl || '',
    attachment: m.attachment && m.attachment.url ? m.attachment : null,
    replyTo,
    reactions: (m.reactions || []).map((r) => ({ emoji: r.emoji, users: (r.users || []).map(String) })),
    deliveredTo: (m.deliveredTo || []).map(String),
    readBy: (m.readBy || []).map(String),
    clientId: m.clientId || null,
    editedAt: m.editedAt || null,
    deletedAt: m.deletedAt || null,
    createdAt: m.createdAt,
    updatedAt: m.updatedAt,
  };
}

export async function fetchMessageDTO(messageId) {
  const doc = await Message.findById(messageId).populate(MESSAGE_POPULATE).lean();
  return serializeMessage(doc);
}

export async function getMembership(conversationId, userId) {
  const conv = await Conversation.findById(conversationId);
  if (!conv) throw notFound('Conversation not found');
  const me = conv.participants.find((p) => String(p.user) === String(userId));
  if (!me) throw notFound('Conversation not found');
  return { conv, me };
}

async function assertCanMessage(conv, userId) {
  const sender = await User.findById(userId).select('fullName blocked accountStatus').lean();
  if (!sender || sender.accountStatus !== 'active') {
    throw forbidden('Your account cannot send messages right now.');
  }
  if (conv.isGroup) return sender;

  const otherPart = conv.participants.find((p) => String(p.user) !== String(userId));
  const other = otherPart ? await User.findById(otherPart.user).select('blocked accountStatus').lean() : null;
  if (!other || other.accountStatus !== 'active') {
    throw forbidden('This user is no longer available.');
  }
  const blockedByMe = (sender.blocked || []).some((id) => String(id) === String(other._id));
  const blockedMe = (other.blocked || []).some((id) => String(id) === String(userId));
  if (blockedByMe || blockedMe) {
    throw forbidden("You can't message this user. Unblock or ask them to unblock you first.");
  }
  return sender;
}

function previewFor(dto) {
  if (dto.messageType === 'text') return truncate(dto.content || '', 140);
  if (dto.messageType === 'image') return '📷 Photo';
  if (dto.messageType === 'video') return '🎥 Video';
  if (dto.messageType === 'audio') return '🎤 Voice message';
  return `📎 ${dto.attachment?.name || 'File'}`;
}

async function notifyOfflineRecipients({ conv, sender, dto }) {
  const tasks = [];
  for (const p of conv.participants) {
    const pid = String(p.user);
    if (pid === String(sender._id)) continue;
    if (p.muted || presence.isOnline(pid)) continue;
    tasks.push(
      (async () => {
        const recipient = await User.findById(pid).select('settings.notifications accountStatus').lean();
        if (!recipient || recipient.accountStatus !== 'active') return;
        const prefs = recipient.settings?.notifications || {};
        if (conv.isGroup ? prefs.groups === false : prefs.messages === false) return;
        const preview = previewFor(dto);
        await createNotification({
          userId: pid,
          type: conv.isGroup ? 'group' : 'message',
          title: conv.isGroup ? conv.groupName || 'Group chat' : sender.fullName,
          message: conv.isGroup ? `${sender.fullName}: ${preview}` : preview,
          conversationId: conv._id,
          messageId: dto._id,
          actorId: sender._id,
        });
      })()
    );
  }
  await Promise.allSettled(tasks);
}

/**
 * Creates a message, updates the conversation preview and pushes realtime
 * events + notifications. Used by both the Socket.IO handler and REST route.
 */
export async function createMessage({ userId, conversationId, input }) {
  const { conv } = await getMembership(conversationId, userId);
  const sender = await assertCanMessage(conv, userId);

  const messageType = input.messageType || 'text';
  const content = String(input.content || '').replace(/\u0000/g, '').trim();

  let attachment = null;
  const rawAttachment = input.attachment?.url ? input.attachment : input.attachmentUrl ? { url: input.attachmentUrl } : null;
  if (rawAttachment) {
    attachment = {
      url: rawAttachment.url,
      publicId: rawAttachment.publicId || '',
      name: (rawAttachment.name || 'Attachment').slice(0, 255),
      size: Number(rawAttachment.size) || 0,
      mimeType: rawAttachment.mimeType || '',
    };
  }
  if (messageType === 'text' && !content) throw badRequest('Message cannot be empty');
  if (messageType !== 'text' && !attachment) throw badRequest('Attachment is required for this message type');

  if (input.replyTo) {
    const target = await Message.findOne({ _id: input.replyTo, conversationId }).select('_id').lean();
    if (!target) throw badRequest('The message you replied to no longer exists');
  }

  // Idempotency: if this client already sent the message, return the stored copy.
  if (input.clientId) {
    const existing = await Message.findOne({ conversationId, senderId: userId, clientId: input.clientId }).select('_id').lean();
    if (existing) return fetchMessageDTO(existing._id);
  }

  const onlineRecipients = conv.participants
    .filter((p) => String(p.user) !== String(userId) && presence.isOnline(p.user))
    .map((p) => p.user);

  const doc = {
    conversationId,
    senderId: userId,
    messageType,
    content,
    attachmentUrl: attachment?.url || '',
    attachment,
    replyTo: input.replyTo || null,
    deliveredTo: [userId, ...onlineRecipients],
    readBy: [userId],
  };
  if (input.clientId) doc.clientId = input.clientId;

  let message;
  try {
    message = await Message.create(doc);
  } catch (err) {
    if (err?.code === 11000 && input.clientId) {
      const existing = await Message.findOne({ conversationId, senderId: userId, clientId: input.clientId }).select('_id').lean();
      if (existing) return fetchMessageDTO(existing._id);
    }
    throw err;
  }

  const lastMessage = {
    messageId: message._id,
    senderId: userId,
    senderName: sender.fullName || 'Unknown user',
    messageType,
    content: messageType === 'text' ? content : content || attachment?.name || '',
    attachmentName: attachment?.name || '',
    deleted: false,
    createdAt: message.createdAt,
  };

  await Conversation.updateOne(
    { _id: conversationId },
    { $set: { lastMessage, updatedAt: message.createdAt, 'participants.$[p].archived': false } },
    { arrayFilters: [{ 'p.user': userId }] }
  );

  const dto = await fetchMessageDTO(message._id);
  getIO()?.to(`conversation:${conversationId}`).emit('message:new', dto);
  await notifyOfflineRecipients({ conv, sender, dto });
  return dto;
}

/** Creates a centered "system" event message (member added, group renamed, ...). */
export async function createSystemMessage(conversationId, actorId, text) {
  const conv = await Conversation.findById(conversationId);
  if (!conv) return null;
  const ids = conv.participants.map((p) => p.user);
  const doc = await Message.create({
    conversationId,
    senderId: actorId,
    messageType: 'system',
    content: String(text).slice(0, 500),
    deliveredTo: ids,
    readBy: ids,
  });
  await Conversation.updateOne({ _id: conversationId }, { $set: { updatedAt: doc.createdAt } });
  const dto = await fetchMessageDTO(doc._id);
  getIO()?.to(`conversation:${conversationId}`).emit('message:new', dto);
  return dto;
}

/** Marks every undelivered message in a conversation as delivered to a user. */
export async function markDelivered(conversationId, userId) {
  const res = await Message.updateMany(
    { conversationId, senderId: { $ne: userId }, deliveredTo: { $ne: userId } },
    { $addToSet: { deliveredTo: userId } }
  );
  if (res.modifiedCount > 0) {
    getIO()?.to(`conversation:${conversationId}`).emit('messages:delivered', {
      conversationId: String(conversationId),
      userId: String(userId),
      at: new Date().toISOString(),
    });
  }
  return res.modifiedCount;
}

/** Marks a conversation as read for a user, updating receipts when allowed. */
export async function markConversationRead(conversationId, user) {
  const { me } = await getMembership(conversationId, user._id);
  const uid = String(user._id);
  const now = new Date();
  await Conversation.updateOne(
    { _id: conversationId, 'participants.user': uid },
    { $max: { 'participants.$.lastReadAt': now } },
    { timestamps: false }
  );

  const io = getIO();
  const receiptsEnabled = user.settings?.privacy?.readReceipts !== false;
  if (receiptsEnabled) {
    await Message.updateMany(
      { conversationId, senderId: { $ne: uid }, readBy: { $ne: uid } },
      { $addToSet: { readBy: uid, deliveredTo: uid } }
    );
    io?.to(`conversation:${conversationId}`).emit('message:read', {
      conversationId: String(conversationId),
      userId: uid,
      readAt: now.toISOString(),
    });
  } else {
    await Message.updateMany(
      { conversationId, senderId: { $ne: uid }, deliveredTo: { $ne: uid } },
      { $addToSet: { deliveredTo: uid } }
    );
    // Only this user's own devices need to know their unread counter is cleared.
    io?.to(`user:${uid}`).emit('message:read', {
      conversationId: String(conversationId),
      userId: uid,
      readAt: now.toISOString(),
    });
  }
  return { readAt: now, receiptsEnabled, lastReadAt: me.lastReadAt || now };
}

/** Paginated history: newest first from the DB, returned oldest-first for display. */
export async function listMessages(user, conversationId, { limit = 30, before } = {}) {
  await getMembership(conversationId, user._id);
  const query = { conversationId };
  if (before) query.createdAt = { $lt: new Date(before) };

  const docs = await Message.find(query)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .populate(MESSAGE_POPULATE)
    .lean();

  const hasMore = docs.length > limit;
  const page = docs.slice(0, limit).reverse();
  const messages = page.map(serializeMessage);

  markDelivered(conversationId, user._id).catch(() => {});

  return {
    messages,
    hasMore,
    nextCursor: hasMore && messages.length ? new Date(messages[0].createdAt).toISOString() : null,
  };
}

export async function editMessage(user, messageId, content) {
  const msg = await Message.findById(messageId);
  if (!msg) throw notFound('Message not found');
  const { conv, me } = await getMembership(msg.conversationId, user._id);
  if (msg.deletedAt) throw badRequest('Deleted messages cannot be edited');
  if (msg.messageType === 'system') throw badRequest('System messages cannot be edited');
  if (String(msg.senderId) !== String(user._id)) throw forbidden('You can only edit your own messages');

  msg.content = content;
  msg.editedAt = new Date();
  await msg.save();

  if (conv.lastMessage?.messageId && String(conv.lastMessage.messageId) === String(msg._id)) {
    await Conversation.updateOne({ _id: conv._id }, { $set: { 'lastMessage.content': content } }, { timestamps: false });
  }

  const dto = await fetchMessageDTO(msg._id);
  getIO()?.to(`conversation:${conv._id}`).emit('message:updated', dto);
  return dto;
}

export async function deleteMessage(user, messageId) {
  const msg = await Message.findById(messageId);
  if (!msg) throw notFound('Message not found');
  const { conv, me } = await getMembership(msg.conversationId, user._id);
  const isOwn = String(msg.senderId) === String(user._id);
  const isGroupAdmin = conv.isGroup && me.role === 'admin';
  if (!isOwn && !isGroupAdmin) throw forbidden('You can only delete your own messages');
  if (msg.messageType === 'system') throw badRequest('System messages cannot be deleted');

  if (!msg.deletedAt) {
    msg.deletedAt = new Date();
    msg.content = '';
    msg.attachmentUrl = '';
    msg.attachment = null;
    msg.reactions = [];
    await msg.save();

    if (conv.lastMessage?.messageId && String(conv.lastMessage.messageId) === String(msg._id)) {
      await Conversation.updateOne(
        { _id: conv._id },
        { $set: { 'lastMessage.deleted': true, 'lastMessage.content': '', 'lastMessage.attachmentName': '' } },
        { timestamps: false }
      );
    }
  }

  const dto = await fetchMessageDTO(msg._id);
  getIO()?.to(`conversation:${conv._id}`).emit('message:deleted', dto);
  return dto;
}

export async function toggleReaction(user, messageId, emoji) {
  const msg = await Message.findById(messageId);
  if (!msg) throw notFound('Message not found');
  const { conv } = await getMembership(msg.conversationId, user._id);
  if (msg.deletedAt) throw badRequest('Deleted messages cannot be reacted to');
  if (msg.messageType === 'system') throw badRequest('You cannot react to system messages');

  const uid = String(user._id);
  const existing = msg.reactions.find((r) => r.emoji === emoji);
  if (existing) {
    if (existing.users.some((u) => String(u) === uid)) {
      existing.users = existing.users.filter((u) => String(u) !== uid);
      if (existing.users.length === 0) msg.reactions = msg.reactions.filter((r) => r.emoji !== emoji);
    } else {
      existing.users.push(user._id);
    }
  } else {
    msg.reactions.push({ emoji, users: [user._id] });
  }
  await msg.save();

  const dto = await fetchMessageDTO(msg._id);
  getIO()?.to(`conversation:${conv._id}`).emit('message:updated', dto);
  return dto;
}

export async function forwardMessage(user, messageId, conversationIds) {
  const src = await Message.findById(messageId).lean();
  if (!src || src.deletedAt) throw notFound('Message not found');
  await getMembership(src.conversationId, user._id);
  if (src.messageType === 'system') throw badRequest('System messages cannot be forwarded');

  const uniqueIds = [...new Set(conversationIds.map(String))];
  const forwarded = [];
  for (const cid of uniqueIds) {
    const target = await Conversation.findById(cid);
    if (!target) continue;
    if (!target.participants.some((p) => String(p.user) === String(user._id))) continue;
    try {
      const dto = await createMessage({
        userId: user._id,
        conversationId: cid,
        input: {
          content: src.content || '',
          messageType: src.messageType || 'text',
          attachmentUrl: src.attachmentUrl || undefined,
          attachment: src.attachment?.url ? src.attachment : undefined,
          clientId: `fwd-${crypto.randomUUID()}`,
        },
      });
      forwarded.push(dto);
    } catch (err) {
      // Skip chats where messaging is not allowed (e.g. blocked DM) and report if none worked.
      if (!(err instanceof ApiError)) throw err;
    }
  }
  if (forwarded.length === 0) throw forbidden('Could not forward the message to the selected chats');
  return forwarded;
}

export async function searchMessages(user, { q, conversationId, limit = 30 }) {
  let ids;
  if (conversationId) {
    await getMembership(conversationId, user._id);
    ids = [conversationId];
  } else {
    const convs = await Conversation.find({ 'participants.user': user._id }).select('_id').lean();
    ids = convs.map((c) => c._id);
  }
  if (ids.length === 0) return [];

  const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const docs = await Message.find({
    conversationId: { $in: ids },
    messageType: { $ne: 'system' },
    deletedAt: null,
    content: regex,
  })
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate(MESSAGE_POPULATE)
    .lean();
  return docs.map(serializeMessage);
}
