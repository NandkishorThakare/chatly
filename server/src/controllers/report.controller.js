import { Report } from '../models/Report.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const createReport = asyncHandler(async (req, res) => {
  const { reportedUserId, reason, details, conversationId } = req.valid.body;
  if (String(reportedUserId) === String(req.user._id)) throw new ApiError(400, 'You cannot report yourself');

  const target = await User.findById(reportedUserId).select('_id accountStatus');
  if (!target || target.accountStatus === 'deleted') throw new ApiError(404, 'User not found');

  const report = await Report.create({
    reporterId: req.user._id,
    reportedUserId,
    reason,
    details: details || '',
    conversationId: conversationId || null,
  });

  res.status(201).json({
    message: 'Thank you. Our moderation team will review this report.',
    report: { _id: report._id, status: report.status },
  });
});
