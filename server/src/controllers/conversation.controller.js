import { Conversation } from '../models/Conversation.js';
import { Message } from '../models/Message.js';
import { User } from '../models/User.js';
import {
  CONVERSATION_POPULATE,
  buildConversationDTO,
  emitConversationNew,
  emitConversationRefresh,
  emitConversationRemoved,
  getConversationDTO,
  loadConversationForMember,
  loadUserConversations,
} from '../services/conversation.service.js';
import { createSystemMessage } from '../services/message.service.js';
import { createNotification } from '../services/notification.service.js';
import { getIO } from '../sockets/state.js';
import { ApiError, badRequest, forbidden, notFound } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const dmKeyFor = (a, b) => [String(a), String(b)].sort().join(':');
const isUrl = (v) => /^(\/uploads\/|https?:\/\/)/.test(v);

async function populatedDTO(conversationId, viewer) {
  const conv = await Conversation.findById(conversationId).populate(CONVERSATION_POPULATE);
  return buildConversationDTO(conv, viewer);
}

function requireGroupAdmin(conv, userId) {
  if (!conv.isGroup) throw badRequest('This action is only available for group chats');
  const me = conv.participants.find((p) => String(p.user) === String(userId));
  if (!me) throw notFound('Group not found');
  if (me.role !== 'admin') throw forbidden('Only group admins can do that');
  return me;
}

export const listConversations = asyncHandler(async (req, res) => {
  const convs = await loadUserConversations(req.user._id);
  const dtos = await Promise.all(convs.map((c) => buildConversationDTO(c, req.user)));
  dtos.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  res.json({ conversations: dtos });
});

export const createConversation = asyncHandler(async (req, res) => {
  const body = req.valid.body;
  const me = req.user;

  /* ── One-to-one chat ── */
  if (!body.isGroup) {
    const { userId } = body;
    if (String(userId) === String(me._id)) throw badRequest('You cannot start a conversation with yourself');

    const other = await User.findById(userId).select('fullName username profilePicture bio status lastSeen settings.privacy blocked accountStatus');
    if (!other || other.accountStatus !== 'active') throw notFound('User not found');

    const blockedByMe = (me.blocked || []).some((id) => String(id) === String(userId));
    const blockedMe = (other.blocked || []).some((id) => String(id) === String(me._id));
    if (blockedByMe || blockedMe) throw forbidden("You can't message this user. Unblock or ask them to unblock you first.");

    const dmKey = dmKeyFor(me._id, userId);
    let conv = await Conversation.findOne({ dmKey });
    let created = false;
    if (!conv) {
      try {
        conv = await Conversation.create({
          isGroup: false,
          dmKey,
          createdBy: me._id,
          participants: [
            { user: me._id, lastReadAt: new Date() },
            { user: userId, lastReadAt: null },
          ],
        });
        created = true;
      } catch (err) {
        if (err.code === 11000) conv = await Conversation.findOne({ dmKey });
        else throw err;
      }
    }
    if (!conv) throw new ApiError(500, 'Could not create the conversation');
    if (!created) {
      // Re-open the chat if this user had archived it.
      await Conversation.updateOne(
        { _id: conv._id, 'participants.user': me._id },
        { $set: { 'participants.$.archived': false } },
        { timestamps: false }
      );
    }

    const dto = await populatedDTO(conv._id, me);
    if (created) await emitConversationNew(conv._id, [me._id, userId]);
    return res.status(created ? 201 : 200).json({ conversation: dto });
  }

  /* ── Group chat ── */
  const { groupName, memberIds, groupDescription = '', groupImage = '' } = body;
  if (groupImage && !isUrl(groupImage)) throw badRequest('Invalid group image URL');

  const uniqueIds = [...new Set(memberIds.map(String))].filter((id) => id !== String(me._id));
  if (uniqueIds.length === 0) throw badRequest('Add at least one other member to create a group');

  const users = await User.find({ _id: { $in: uniqueIds }, accountStatus: 'active' }).select('_id').lean();
  if (users.length !== uniqueIds.length) throw badRequest('One or more selected users are not available');

  const conv = await Conversation.create({
    isGroup: true,
    groupName,
    groupDescription,
    groupImage,
    createdBy: me._id,
    participants: [
      { user: me._id, role: 'admin', lastReadAt: new Date() },
      ...users.map((u) => ({ user: u._id, role: 'member', lastReadAt: null })),
    ],
  });

  await createSystemMessage(conv._id, me._id, `${me.fullName} created the group "${groupName}"`);
  await emitConversationNew(conv._id, [me._id, ...users.map((u) => u._id)]);
  const dto = await populatedDTO(conv._id, me);

  await Promise.allSettled(
    users.map((u) =>
      createNotification({
        userId: u._id,
        type: 'group',
        title: 'Added to a group',
        message: `${me.fullName} added you to "${groupName}"`,
        conversationId: conv._id,
        actorId: me._id,
      })
    )
  );

  res.status(201).json({ conversation: dto });
});

export const getConversation = asyncHandler(async (req, res) => {
  const conv = await loadConversationForMember(req.valid.params.id, req.user);
  res.json({ conversation: await buildConversationDTO(conv, req.user) });
});

export const updateConversation = asyncHandler(async (req, res) => {
  const { id } = req.valid.params;
  const { groupName, groupDescription, groupImage } = req.valid.body;
  const conv = await Conversation.findById(id);
  if (!conv) throw notFound('Group not found');
  requireGroupAdmin(conv, req.user._id);

  let changed = false;
  if (groupName !== undefined && groupName !== conv.groupName) {
    conv.groupName = groupName;
    changed = true;
  }
  if (groupDescription !== undefined && groupDescription !== conv.groupDescription) {
    conv.groupDescription = groupDescription;
    changed = true;
  }
  if (groupImage !== undefined && groupImage !== conv.groupImage) {
    if (groupImage && !isUrl(groupImage)) throw badRequest('Invalid group image URL');
    conv.groupImage = groupImage;
    changed = true;
  }
  await conv.save();

  if (changed) await createSystemMessage(conv._id, req.user._id, `${req.user.fullName} updated the group details`);
  emitConversationRefresh(conv._id);
  res.json({ message: 'Group updated successfully', conversation: await populatedDTO(conv._id, req.user) });
});

export const updateConversationSettings = asyncHandler(async (req, res) => {
  const { id } = req.valid.params;
  await loadConversationForMember(id, req.user);

  const set = {};
  for (const [key, value] of Object.entries(req.valid.body)) set[`participants.$.${key}`] = value;
  await Conversation.updateOne({ _id: id, 'participants.user': req.user._id }, { $set: set }, { timestamps: false });

  const conv = await Conversation.findById(id).populate(CONVERSATION_POPULATE);
  const dto = await buildConversationDTO(conv, req.user);
  // Keep the user's other devices in sync.
  getIO()?.to(`user:${req.user._id}`).emit('conversation:settings', {
    conversationId: String(id),
    userId: String(req.user._id),
    settings: dto.mySettings,
  });
  res.json({ message: 'Conversation settings updated', conversation: dto });
});

export const addMembers = asyncHandler(async (req, res) => {
  const { id } = req.valid.params;
  const conv = await Conversation.findById(id);
  if (!conv) throw notFound('Group not found');
  requireGroupAdmin(conv, req.user._id);

  const existing = new Set(conv.participants.map((p) => String(p.user)));
  const toAdd = [...new Set(req.valid.body.userIds.map(String))].filter((uid) => !existing.has(uid));
  if (toAdd.length === 0) throw badRequest('Those users are already in the group');

  const users = await User.find({ _id: { $in: toAdd }, accountStatus: 'active' }).select('fullName username').lean();
  if (users.length === 0) throw badRequest('No available users to add');

  for (const u of users) {
    conv.participants.push({ user: u._id, role: 'member', joinedAt: new Date(), lastReadAt: new Date() });
  }
  await conv.save();

  await createSystemMessage(conv._id, req.user._id, `${req.user.fullName} added ${users.map((u) => u.fullName).join(', ')}`);
  await emitConversationNew(conv._id, users.map((u) => u._id));
  emitConversationRefresh(conv._id);

  await Promise.allSettled(
    users.map((u) =>
      createNotification({
        userId: u._id,
        type: 'group',
        title: conv.groupName || 'Group chat',
        message: `${req.user.fullName} added you to "${conv.groupName}"`,
        conversationId: conv._id,
        actorId: req.user._id,
      })
    )
  );

  res.json({ message: 'Members added successfully', conversation: await populatedDTO(conv._id, req.user) });
});

export const removeMember = asyncHandler(async (req, res) => {
  const { id, userId } = req.valid.params;
  const conv = await Conversation.findById(id);
  if (!conv) throw notFound('Group not found');
  requireGroupAdmin(conv, req.user._id);

  if (String(userId) === String(req.user._id)) throw badRequest('Use "Leave group" to leave the group');
  const target = conv.participants.find((p) => String(p.user) === String(userId));
  if (!target) throw notFound('Member not found');

  const targetUser = await User.findById(userId).select('fullName username').lean();
  conv.participants = conv.participants.filter((p) => String(p.user) !== String(userId));
  await conv.save();

  emitConversationRemoved(conv._id, userId);
  await createSystemMessage(conv._id, req.user._id, `${req.user.fullName} removed ${targetUser?.fullName || 'a member'} from the group`);
  emitConversationRefresh(conv._id);

  createNotification({
    userId,
    type: 'group',
    title: conv.groupName || 'Group chat',
    message: `You were removed from "${conv.groupName}"`,
    conversationId: conv._id,
    actorId: req.user._id,
  }).catch(() => {});

  res.json({ message: 'Member removed', conversation: await populatedDTO(conv._id, req.user) });
});

export const updateMemberRole = asyncHandler(async (req, res) => {
  const { id, userId } = req.valid.params;
  const { role } = req.valid.body;
  const conv = await Conversation.findById(id);
  if (!conv) throw notFound('Group not found');
  requireGroupAdmin(conv, req.user._id);

  const target = conv.participants.find((p) => String(p.user) === String(userId));
  if (!target) throw notFound('Member not found');
  if (target.role === role) {
    return res.json({ message: 'Member role unchanged', conversation: await populatedDTO(conv._id, req.user) });
  }

  const adminCount = conv.participants.filter((p) => p.role === 'admin').length;
  if (target.role === 'admin' && role === 'member' && adminCount <= 1) {
    throw badRequest('A group needs at least one admin. Promote another member first.');
  }

  target.role = role;
  await conv.save();
  const targetUser = await User.findById(userId).select('fullName').lean();
  await createSystemMessage(
    conv._id,
    req.user._id,
    role === 'admin'
      ? `${targetUser?.fullName || 'A member'} is now a group admin`
      : `${targetUser?.fullName || 'A member'} is no longer a group admin`
  );
  emitConversationRefresh(conv._id);
  res.json({ message: 'Member role updated', conversation: await populatedDTO(conv._id, req.user) });
});

export const leaveGroup = asyncHandler(async (req, res) => {
  const { id } = req.valid.params;
  const conv = await Conversation.findById(id);
  if (!conv) throw notFound('Group not found');
  if (!conv.isGroup) throw badRequest('You can only leave group chats');
  const me = conv.participants.find((p) => String(p.user) === String(req.user._id));
  if (!me) throw notFound('Group not found');

  const remaining = conv.participants.filter((p) => String(p.user) !== String(req.user._id));
  if (remaining.length === 0) {
    await Promise.all([Conversation.deleteOne({ _id: conv._id }), Message.deleteMany({ conversationId: conv._id })]);
    emitConversationRemoved(conv._id, req.user._id);
    return res.json({ message: 'You left and the group was deleted' });
  }

  let promoted = null;
  if (me.role === 'admin' && !remaining.some((p) => p.role === 'admin')) {
    remaining[0].role = 'admin';
    promoted = remaining[0].user;
  }
  conv.participants = remaining;
  await conv.save();

  emitConversationRemoved(conv._id, req.user._id);
  await createSystemMessage(conv._id, req.user._id, `${req.user.fullName} left the group`);
  if (promoted) {
    const promotedUser = await User.findById(promoted).select('fullName').lean();
    await createSystemMessage(conv._id, req.user._id, `${promotedUser?.fullName || 'A member'} is now a group admin`);
  }
  emitConversationRefresh(conv._id);

  res.json({ message: 'You left the group' });
});
