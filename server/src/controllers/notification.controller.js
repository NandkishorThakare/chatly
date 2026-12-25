import { Notification } from '../models/Notification.js';
import { serializeNotification } from '../services/notification.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPage } from '../utils/helpers.js';
import { ApiError } from '../utils/ApiError.js';

export const listNotifications = asyncHandler(async (req, res) => {
  const { page, limit, skip } = buildPage(req.valid.query);
  const filter = { userId: req.user._id };
  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ ...filter, isRead: false }),
  ]);
  res.json({
    notifications: items.map(serializeNotification),
    unreadCount,
    pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
  });
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: req.valid.params.id, userId: req.user._id },
    { $set: { isRead: true } },
    { new: true }
  );
  if (!notification) throw new ApiError(404, 'Notification not found');
  res.json({ notification: serializeNotification(notification) });
});

export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  const result = await Notification.updateMany({ userId: req.user._id, isRead: false }, { $set: { isRead: true } });
  res.json({ message: 'All notifications marked as read', modified: result.modifiedCount });
});

export const deleteNotification = asyncHandler(async (req, res) => {
  const result = await Notification.deleteOne({ _id: req.valid.params.id, userId: req.user._id });
  if (result.deletedCount === 0) throw new ApiError(404, 'Notification not found');
  res.json({ message: 'Notification deleted' });
});
