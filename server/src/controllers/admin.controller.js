import { Conversation } from '../models/Conversation.js';
import { Message } from '../models/Message.js';
import { Report } from '../models/Report.js';
import { Session } from '../models/Session.js';
import { User } from '../models/User.js';
import { getIO, presence } from '../sockets/state.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPage, escapeRegex } from '../utils/helpers.js';

const DAY_MS = 24 * 60 * 60 * 1000;

const adminUserView = (u) => ({
  _id: String(u._id),
  fullName: u.fullName,
  username: u.username,
  email: u.email,
  profilePicture: u.profilePicture || '',
  role: u.role,
  accountStatus: u.accountStatus,
  emailVerified: Boolean(u.emailVerified),
  status: presence.isOnline(u._id) ? 'online' : 'offline',
  lastSeen: u.lastSeen,
  createdAt: u.createdAt,
});

export const getStats = asyncHandler(async (req, res) => {
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * DAY_MS);
  const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const sixDaysAgo = new Date(startOfToday.getTime() - 6 * DAY_MS);

  const [
    totalUsers,
    activeUsers,
    suspendedUsers,
    groups,
    dms,
    totalMessages,
    messagesToday,
    newUsers7d,
    totalReports,
    openReports,
  ] = await Promise.all([
    User.countDocuments({ accountStatus: { $ne: 'deleted' } }),
    User.countDocuments({ accountStatus: 'active', lastSeen: { $gte: weekAgo } }),
    User.countDocuments({ accountStatus: 'suspended' }),
    Conversation.countDocuments({ isGroup: true }),
    Conversation.countDocuments({ isGroup: false }),
    Message.countDocuments({}),
    Message.countDocuments({ createdAt: { $gte: startOfToday } }),
    User.countDocuments({ accountStatus: { $ne: 'deleted' }, createdAt: { $gte: weekAgo } }),
    Report.countDocuments({}),
    Report.countDocuments({ status: 'open' }),
  ]);

  const [messageSeries, userSeries] = await Promise.all([
    Message.aggregate([
      { $match: { createdAt: { $gte: sixDaysAgo } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'UTC' } }, count: { $sum: 1 } } },
    ]),
    User.aggregate([
      { $match: { createdAt: { $gte: sixDaysAgo }, accountStatus: { $ne: 'deleted' } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'UTC' } }, count: { $sum: 1 } } },
    ]),
  ]);
  const msgMap = new Map(messageSeries.map((s) => [s._id, s.count]));
  const userMap = new Map(userSeries.map((s) => [s._id, s.count]));
  const daily = [];
  for (let i = 0; i < 7; i += 1) {
    const key = new Date(sixDaysAgo.getTime() + i * DAY_MS).toISOString().slice(0, 10);
    daily.push({ date: key, messages: msgMap.get(key) || 0, newUsers: userMap.get(key) || 0 });
  }

  res.json({
    totals: {
      totalUsers,
      activeUsers,
      suspendedUsers,
      onlineUsers: presence.count(),
      totalConversations: groups + dms,
      groupConversations: groups,
      directConversations: dms,
      totalMessages,
      messagesToday,
      newUsers7d,
      totalReports,
      openReports,
    },
    daily,
    generatedAt: now.toISOString(),
  });
});

export const listUsers = asyncHandler(async (req, res) => {
  const { q, status, role, page, limit } = req.valid.query;
  const { page: p, limit: l, skip } = buildPage({ page, limit });

  const filter = {};
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ fullName: rx }, { username: rx }, { email: rx }];
  }
  filter.accountStatus = status || { $ne: 'deleted' };
  if (role) filter.role = role;

  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(l).lean(),
    User.countDocuments(filter),
  ]);

  res.json({
    users: users.map(adminUserView),
    pagination: { page: p, limit: l, total, pages: Math.max(1, Math.ceil(total / l)) },
  });
});

export const updateUser = asyncHandler(async (req, res) => {
  const { id } = req.valid.params;
  const { accountStatus, role } = req.valid.body;

  if (id === String(req.user._id)) {
    throw new ApiError(400, 'You cannot suspend or change the role of your own account');
  }
  const target = await User.findById(id);
  if (!target || target.accountStatus === 'deleted') throw new ApiError(404, 'User not found');

  if (accountStatus) target.accountStatus = accountStatus;
  if (role) target.role = role;
  await target.save();

  if (accountStatus === 'suspended') {
    await Session.deleteMany({ user: target._id });
    const io = getIO();
    io?.in(`user:${target._id}`).disconnectSockets(true);
    io?.emit('presence:update', { userId: String(target._id), online: false, lastSeen: new Date().toISOString() });
    await User.updateOne({ _id: target._id }, { $set: { status: 'offline', lastSeen: new Date() } });
  }

  res.json({ message: 'User updated successfully', user: adminUserView(target) });
});

export const listReports = asyncHandler(async (req, res) => {
  const { status, page, limit } = req.valid.query;
  const { page: p, limit: l, skip } = buildPage({ page, limit });
  const filter = {};
  if (status) filter.status = status;

  const [reports, total] = await Promise.all([
    Report.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(l)
      .populate('reporterId', 'fullName username email')
      .populate('reportedUserId', 'fullName username email accountStatus')
      .lean(),
    Report.countDocuments(filter),
  ]);

  res.json({
    reports: reports.map((r) => ({
      _id: String(r._id),
      reason: r.reason,
      details: r.details || '',
      status: r.status,
      conversationId: r.conversationId ? String(r.conversationId) : null,
      createdAt: r.createdAt,
      reviewedAt: r.reviewedAt || null,
      reporter: r.reporterId
        ? { _id: String(r.reporterId._id), fullName: r.reporterId.fullName, username: r.reporterId.username, email: r.reporterId.email }
        : null,
      reportedUser: r.reportedUserId
        ? {
            _id: String(r.reportedUserId._id),
            fullName: r.reportedUserId.fullName,
            username: r.reportedUserId.username,
            email: r.reportedUserId.email,
            accountStatus: r.reportedUserId.accountStatus,
          }
        : null,
    })),
    pagination: { page: p, limit: l, total, pages: Math.max(1, Math.ceil(total / l)) },
  });
});

export const updateReport = asyncHandler(async (req, res) => {
  const report = await Report.findByIdAndUpdate(
    req.valid.params.id,
    { $set: { status: req.valid.body.status, reviewedBy: req.user._id, reviewedAt: new Date() } },
    { new: true }
  );
  if (!report) throw new ApiError(404, 'Report not found');
  res.json({ message: 'Report updated', report: { _id: String(report._id), status: report.status } });
});
