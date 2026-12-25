import { Session } from '../models/Session.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { verifyAccessToken } from '../utils/crypto.js';
import { asyncHandler } from '../utils/asyncHandler.js';

/**
 * Verifies a bearer JWT and its server-side session, then loads the user.
 * Shared by the HTTP auth middleware and the Socket.IO handshake.
 */
export async function authenticateToken(token, { allowSuspended = false } = {}) {
  if (!token || typeof token !== 'string') {
    throw new ApiError(401, 'Authentication required');
  }
  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    throw new ApiError(401, 'Your session has expired. Please sign in again.');
  }
  const user = await User.findById(payload.sub);
  if (!user || user.accountStatus === 'deleted') {
    throw new ApiError(401, 'This account is no longer available.');
  }
  if (user.accountStatus === 'suspended' && !allowSuspended) {
    throw new ApiError(403, 'Your account has been suspended. Please contact support.');
  }
  const session = await Session.findById(payload.sid).lean();
  if (!session || String(session.user) !== String(payload.sub) || session.expiresAt.getTime() <= Date.now()) {
    throw new ApiError(401, 'Your session has expired. Please sign in again.');
  }
  return { user, session };
}

export const requireAuth = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
  const { user, session } = await authenticateToken(token);
  req.user = user;
  req.sessionId = session._id;
  next();
});

export const requireAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== 'admin') {
    return next(new ApiError(403, 'Administrator access is required'));
  }
  next();
};
