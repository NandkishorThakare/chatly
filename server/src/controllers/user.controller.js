import { Contact } from '../models/Contact.js';
import { Session } from '../models/Session.js';
import { User } from '../models/User.js';
import { validateAndStoreFile } from '../services/upload.service.js';
import { getIO } from '../sockets/state.js';
import { ApiError, badRequest, conflict, notFound } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { hashPassword, randomToken, verifyPassword } from '../utils/crypto.js';
import { escapeRegex } from '../utils/helpers.js';
import { publicUser, userSummary } from '../utils/publicUser.js';

const PRIVATE_PROFILE_FIELDS = 'fullName username profilePicture bio status lastSeen settings.privacy';

export const getMe = asyncHandler(async (req, res) => {
  res.json({ user: publicUser(req.user, { self: true }) });
});

export const updateMe = asyncHandler(async (req, res) => {
  const { fullName, username, bio, profilePicture } = req.valid.body;
  const user = req.user;

  if (username && username !== user.username) {
    const taken = await User.exists({ username, _id: { $ne: user._id } });
    if (taken) throw conflict('That username is already taken. Please choose another one.');
    user.username = username;
  }
  if (fullName !== undefined) user.fullName = fullName;
  if (bio !== undefined) user.bio = bio;
  if (profilePicture !== undefined) {
    if (profilePicture !== '' && !/^(\/uploads\/|https?:\/\/)/.test(profilePicture)) {
      throw badRequest('Invalid profile picture URL');
    }
    user.profilePicture = profilePicture;
  }
  await user.save();
  res.json({ message: 'Profile updated successfully', user: publicUser(user, { self: true }) });
});

export const uploadAvatar = asyncHandler(async (req, res) => {
  const file = await validateAndStoreFile(req.file, { folder: 'avatars', imagesOnly: true });
  req.user.profilePicture = file.url;
  await req.user.save();
  res.json({ message: 'Profile picture updated', profilePicture: file.url, user: publicUser(req.user, { self: true }) });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.valid.body;
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!user || !(await verifyPassword(currentPassword, user.passwordHash))) {
    throw badRequest('Your current password is incorrect');
  }
  if (await verifyPassword(newPassword, user.passwordHash)) {
    throw badRequest('Your new password must be different from your current password');
  }
  user.passwordHash = await hashPassword(newPassword);
  await user.save();
  // Sign out all other devices; keep the current session active.
  await Session.deleteMany({ user: user._id, _id: { $ne: req.sessionId } });
  res.json({ message: 'Password changed successfully. Other devices have been signed out.' });
});

export const updateSettings = asyncHandler(async (req, res) => {
  const { theme, language, notifications, privacy } = req.valid.body;
  const set = {};
  if (theme !== undefined) set['settings.theme'] = theme;
  if (language !== undefined) set['settings.language'] = language;
  for (const [key, value] of Object.entries(notifications || {})) set[`settings.notifications.${key}`] = Boolean(value);
  for (const [key, value] of Object.entries(privacy || {})) set[`settings.privacy.${key}`] = Boolean(value);

  await User.updateOne({ _id: req.user._id }, { $set: set });
  const user = await User.findById(req.user._id);
  res.json({ message: 'Settings saved', user: publicUser(user, { self: true }) });
});

export const deleteMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!user || !(await verifyPassword(req.valid.body.password, user.passwordHash))) {
    throw badRequest('Your password is incorrect');
  }

  const rawId = String(user._id);
  const anonymized = `deleted_${rawId.slice(-8)}`;
  user.fullName = 'Deleted user';
  user.username = anonymized;
  user.email = `${anonymized}@deleted.local`;
  user.passwordHash = await hashPassword(randomToken());
  user.profilePicture = '';
  user.bio = '';
  user.blocked = [];
  user.role = 'user';
  user.accountStatus = 'deleted';
  user.emailVerified = false;
  user.status = 'offline';
  user.lastSeen = new Date();
  user.emailVerificationTokenHash = undefined;
  user.emailVerificationExpires = undefined;
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpires = undefined;
  await user.save();

  await Promise.all([Session.deleteMany({ user: user._id }), Contact.deleteMany({ $or: [{ userId: user._id }, { contactId: user._id }] })]);
  // Disconnect any open sockets for this account.
  getIO()?.in(`user:${rawId}`).disconnectSockets(true);

  res.json({ message: 'Your account has been deleted.' });
});

export const searchUsers = asyncHandler(async (req, res) => {
  const { q, limit = 20 } = req.valid.query;
  const rx = new RegExp(escapeRegex(q), 'i');
  const me = req.user;

  const users = await User.find({
    _id: { $nin: [me._id, ...(me.blocked || [])] },
    accountStatus: 'active',
    blocked: { $ne: me._id },
    $or: [
      { username: rx },
      { fullName: rx },
      { $and: [{ email: rx }, { 'settings.privacy.allowSearchByEmail': { $ne: false } }] },
    ],
  })
    .select(PRIVATE_PROFILE_FIELDS)
    .limit(Math.min(Number(limit) || 20, 30))
    .lean();

  const contacts = await Contact.find({ userId: me._id, contactId: { $in: users.map((u) => u._id) } })
    .select('contactId')
    .lean();
  const contactSet = new Set(contacts.map((c) => String(c.contactId)));

  res.json({
    users: users.map((u) => ({
      ...userSummary(u, { selfId: me._id }),
      isContact: contactSet.has(String(u._id)),
    })),
  });
});

export const getUserProfile = asyncHandler(async (req, res) => {
  const { id } = req.valid.params;
  const target = await User.findById(id).select(PRIVATE_PROFILE_FIELDS);
  if (!target || target.accountStatus === 'deleted') throw notFound('User not found');

  const isContact = await Contact.exists({ userId: req.user._id, contactId: target._id });
  const isBlockedByMe = (req.user.blocked || []).some((uid) => String(uid) === String(target._id));

  res.json({
    user: {
      ...userSummary(target, { selfId: req.user._id }),
      createdAt: target.createdAt,
      isContact: Boolean(isContact),
      isBlockedByMe,
    },
  });
});

export const getBlockedUsers = asyncHandler(async (req, res) => {
  const me = await User.findById(req.user._id).populate({
    path: 'blocked',
    select: PRIVATE_PROFILE_FIELDS,
  });
  res.json({ users: (me.blocked || []).filter(Boolean).map((u) => userSummary(u, { selfId: me._id })) });
});

export const blockUser = asyncHandler(async (req, res) => {
  const { id } = req.valid.params;
  if (id === String(req.user._id)) throw badRequest('You cannot block yourself');

  const target = await User.findById(id).select('fullName username accountStatus');
  if (!target || target.accountStatus === 'deleted') throw notFound('User not found');

  await User.updateOne({ _id: req.user._id }, { $addToSet: { blocked: target._id } });
  // Blocking also removes any contact relationship in both directions.
  await Contact.deleteMany({
    $or: [
      { userId: req.user._id, contactId: target._id },
      { userId: target._id, contactId: req.user._id },
    ],
  });

  res.json({ message: `${target.fullName} has been blocked`, blocked: true });
});

export const unblockUser = asyncHandler(async (req, res) => {
  const { id } = req.valid.params;
  const target = await User.findById(id).select('fullName username');
  if (!target) throw notFound('User not found');
  await User.updateOne({ _id: req.user._id }, { $pull: { blocked: target._id } });
  res.json({ message: `${target.fullName} has been unblocked`, blocked: false });
});
