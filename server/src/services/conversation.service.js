import { Conversation } from '../models/Conversation.js';
import { Message } from '../models/Message.js';
import { User } from '../models/User.js';
import { getIO, presence } from '../sockets/state.js';
import { userSummary } from '../utils/publicUser.js';
import { notFound } from '../utils/ApiError.js';

export const CONVERSATION_POPULATE = {
  path: 'participants.user',
  select: 'fullName username profilePicture bio status lastSeen accountStatus blocked settings.privacy',
};

const DELETED_USER_SUMMARY = {
  fullName: 'Deleted user',
  username: 'deleted',
  profilePicture: '',
  bio: '',
  status: 'offline',
  lastSeen: null,
  role: 'user',
};

export async function unreadCountFor(conv, userId) {
  const uid = String(userId);
  const me = conv.participants.find((p) => String(p.user?._id || p.user) === uid);
  if (!me) return 0;
  const since = me.lastReadAt || me.joinedAt || new Date(0);
  return Message.countDocuments({
    conversationId: conv._id,
    senderId: { $ne: uid },
    messageType: { $ne: 'system' },
    deletedAt: null,
    createdAt: { $gt: since },
  });
}

/** Turns a populated conversation document into the API shape for one viewer. */
export function serializeConversation(conv, { userId, unreadCount = 0, isBlockedByMe = false, hasBlockedMe = false }) {
  const uid = String(userId);
  const c = typeof conv.toObject === 'function' ? conv.toObject() : conv;
  const me = c.participants.find((p) => String(p.user?._id || p.user) === uid);
  if (!me) return null;

  let otherUser = null;
  let participants = [];
  if (c.isGroup) {
    participants = c.participants.map((p) => {
      const summary = p.user && p.user._id ? userSummary(p.user, { selfId: uid }) : { _id: String(p.user), ...DELETED_USER_SUMMARY };
      return { ...summary, memberRole: p.role, joinedAt: p.joinedAt };
    });
  } else {
    const other = c.participants.find((p) => String(p.user?._id || p.user) !== uid);
    if (other) {
      otherUser = other.user && other.user._id ? userSummary(other.user, { selfId: uid }) : { _id: String(other.user), ...DELETED_USER_SUMMARY };
    }
  }

  const lm = c.lastMessage;
  return {
    _id: String(c._id),
    isGroup: Boolean(c.isGroup),
    groupName: c.groupName || '',
    groupImage: c.groupImage || '',
    groupDescription: c.groupDescription || '',
    createdBy: c.createdBy ? String(c.createdBy) : null,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    otherUser,
    participants,
    lastMessage: lm?.messageId
      ? {
          _id: String(lm.messageId),
          senderId: lm.senderId ? String(lm.senderId) : null,
          senderName: lm.senderName || '',
          messageType: lm.messageType || 'text',
          content: lm.content || '',
          attachmentName: lm.attachmentName || '',
          deleted: Boolean(lm.deleted),
          createdAt: lm.createdAt,
        }
      : null,
    mySettings: {
      role: me.role,
      muted: Boolean(me.muted),
      archived: Boolean(me.archived),
      pinned: Boolean(me.pinned),
      lastReadAt: me.lastReadAt || null,
      joinedAt: me.joinedAt || null,
    },
    unreadCount,
    blocked: Boolean(isBlockedByMe),
    blockedByOther: Boolean(hasBlockedMe),
    isOnline: c.isGroup ? undefined : Boolean(otherUser?.status === 'online' && presence.isOnline(otherUser?._id)),
  };
}

/** Builds the conversation DTO for a viewer (adds unread count + block flags). */
export async function buildConversationDTO(conv, viewer) {
  const uid = String(viewer._id);
  const c = typeof conv.toObject === 'function' ? conv.toObject() : conv;
  const myBlocked = new Set((viewer.blocked || []).map(String));

  let isBlockedByMe = false;
  let hasBlockedMe = false;
  if (!c.isGroup) {
    const other = c.participants.find((p) => String(p.user?._id || p.user) !== uid);
    const otherId = String(other?.user?._id || other?.user || '');
    isBlockedByMe = myBlocked.has(otherId);
    hasBlockedMe = Boolean(other?.user?.blocked?.some?.((id) => String(id) === uid));
  }
  const unreadCount = await unreadCountFor(c, uid);
  return serializeConversation(c, { userId: uid, unreadCount, isBlockedByMe, hasBlockedMe });
}

export async function loadConversationForMember(conversationId, viewer) {
  const conv = await Conversation.findById(conversationId).populate(CONVERSATION_POPULATE);
  if (!conv) throw notFound('Conversation not found');
  const uid = String(viewer._id);
  if (!conv.participants.some((p) => String(p.user?._id || p.user) === uid)) {
    throw notFound('Conversation not found');
  }
  return conv;
}

export async function getConversationDTO(conversationId, viewer) {
  const conv = await loadConversationForMember(conversationId, viewer);
  return buildConversationDTO(conv, viewer);
}

/** Loads every conversation of a user with the standard population. */
export async function loadUserConversations(userId) {
  return Conversation.find({ 'participants.user': userId }).populate(CONVERSATION_POPULATE).sort({ updatedAt: -1 });
}

/** Sends a fresh `conversation:new` DTO to every listed user and joins their sockets to the room. */
export async function emitConversationNew(conversationId, userIds) {
  const io = getIO();
  if (!io) return;
  const room = `conversation:${conversationId}`;
  for (const uid of userIds) {
    const id = String(uid);
    io.in(`user:${id}`).socketsJoin(room);
    const viewer = await User.findById(id);
    if (!viewer) continue;
    const dto = await getConversationDTO(conversationId, viewer);
    if (dto) io.to(`user:${id}`).emit('conversation:new', dto);
  }
}

/** Tells members of a conversation to refresh its details (members, name, ...). */
export function emitConversationRefresh(conversationId) {
  getIO()?.to(`conversation:${conversationId}`).emit('conversation:refresh', { conversationId: String(conversationId) });
}

/** Removes a user from the conversation and notifies their devices. */
export function emitConversationRemoved(conversationId, userId) {
  const io = getIO();
  if (!io) return;
  const id = String(userId);
  io.in(`user:${id}`).socketsLeave(`conversation:${conversationId}`);
  io.to(`user:${id}`).emit('conversation:removed', { conversationId: String(conversationId) });
}
