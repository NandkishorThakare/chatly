import { env } from '../config/env.js';
import { Session } from '../models/Session.js';
import { User } from '../models/User.js';
import { isEmailConfigured, sendPasswordResetEmail, sendVerificationEmail } from '../services/email.service.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { hashPassword, hashToken, randomToken, signAccessToken, verifyPassword } from '../utils/crypto.js';
import { publicUser } from '../utils/publicUser.js';

const DAY_MS = 24 * 60 * 60 * 1000;

async function createSession(user, remember, req) {
  const days = remember ? env.rememberSessionDays : env.sessionDays;
  const expiresAt = new Date(Date.now() + days * DAY_MS);
  const session = await Session.create({
    user: user._id,
    expiresAt,
    userAgent: String(req.headers['user-agent'] || '').slice(0, 300),
  });
  const token = signAccessToken(user._id, session._id, expiresAt);
  return { token, expiresAt, remember: Boolean(remember) };
}

/** In development without SMTP we expose the links so the flow can be tested. */
const devLinks = (links) => {
  if (env.isProd || isEmailConfigured()) return {};
  if (!links || Object.keys(links).length === 0) return {};
  return { devLinks: links };
};

export const register = asyncHandler(async (req, res) => {
  const { fullName, username, email, password } = req.valid.body;

  const existing = await User.findOne({ $or: [{ email }, { username }] }).select('email username').lean();
  if (existing) {
    if (existing.email === email) throw new ApiError(409, 'An account with this email already exists. Try signing in instead.');
    throw new ApiError(409, 'That username is already taken. Please choose another one.');
  }

  const verificationToken = randomToken();
  const user = await User.create({
    fullName,
    username,
    email,
    passwordHash: await hashPassword(password),
    emailVerified: false,
    emailVerificationTokenHash: hashToken(verificationToken),
    emailVerificationExpires: new Date(Date.now() + env.verificationTokenTtlMs),
  });

  const verificationUrl = `${env.clientUrl}/verify-email?token=${verificationToken}`;
  sendVerificationEmail(user, verificationToken).catch((err) => console.error('[email] verification email failed:', err.message));

  const { token } = await createSession(user, false, req);
  res.status(201).json({
    token,
    user: publicUser(user, { self: true }),
    message: 'Account created successfully. Welcome to Chatly!',
    ...devLinks({ verificationUrl }),
  });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password, remember } = req.valid.body;

  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user || user.accountStatus === 'deleted' || !(await verifyPassword(password, user.passwordHash))) {
    throw new ApiError(401, 'Invalid email or password. Please check your details and try again.');
  }
  if (user.accountStatus === 'suspended') {
    throw new ApiError(403, 'Your account has been suspended. Please contact support for help.');
  }

  const { token, expiresAt } = await createSession(user, remember, req);
  res.json({ token, expiresAt, user: publicUser(user, { self: true }) });
});

export const logout = asyncHandler(async (req, res) => {
  await Session.deleteOne({ _id: req.sessionId });
  res.json({ message: 'You have been logged out successfully' });
});

export const me = asyncHandler(async (req, res) => {
  res.json({ user: publicUser(req.user, { self: true }) });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.valid.body;
  const user = await User.findOne({ email, accountStatus: 'active' });
  let resetUrl;

  if (user) {
    const resetToken = randomToken();
    user.passwordResetTokenHash = hashToken(resetToken);
    user.passwordResetExpires = new Date(Date.now() + env.resetTokenTtlMs);
    await user.save();
    resetUrl = `${env.clientUrl}/reset-password?token=${resetToken}`;
    await sendPasswordResetEmail(user, resetToken).catch((err) => console.error('[email] reset email failed:', err.message));
  }

  // Always the same response so attackers cannot probe registered emails.
  res.json({
    message: 'If an account exists for that email, we have sent a password reset link. Please check your inbox.',
    ...devLinks(resetUrl ? { resetUrl } : {}),
  });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { token, password } = req.valid.body;
  const user = await User.findOne({
    passwordResetTokenHash: hashToken(token),
    passwordResetExpires: { $gt: new Date() },
  }).select('+passwordResetTokenHash +passwordResetExpires');

  if (!user) throw new ApiError(400, 'This reset link is invalid or has expired. Please request a new one.');

  user.passwordHash = await hashPassword(password);
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpires = undefined;
  await user.save();
  // Invalidate every existing session after a password reset.
  await Session.deleteMany({ user: user._id });

  res.json({ message: 'Password updated successfully. You can now sign in with your new password.' });
});

export const verifyEmail = asyncHandler(async (req, res) => {
  const { token } = req.valid.body;
  const user = await User.findOne({
    emailVerificationTokenHash: hashToken(token),
    emailVerificationExpires: { $gt: new Date() },
  }).select('+emailVerificationTokenHash +emailVerificationExpires');

  if (!user) {
    throw new ApiError(400, 'This verification link is invalid or has expired. Request a new link from your profile.');
  }

  user.emailVerified = true;
  user.emailVerificationTokenHash = undefined;
  user.emailVerificationExpires = undefined;
  await user.save();

  res.json({ message: 'Your email address has been verified successfully!', user: publicUser(user, { self: true }) });
});

export const resendVerification = asyncHandler(async (req, res) => {
  if (req.user.emailVerified) throw new ApiError(400, 'Your email address is already verified.');

  const verificationToken = randomToken();
  req.user.emailVerificationTokenHash = hashToken(verificationToken);
  req.user.emailVerificationExpires = new Date(Date.now() + env.verificationTokenTtlMs);
  await req.user.save();

  const verificationUrl = `${env.clientUrl}/verify-email?token=${verificationToken}`;
  await sendVerificationEmail(req.user, verificationToken).catch((err) => console.error('[email] verification email failed:', err.message));

  res.json({ message: 'Verification email sent. Please check your inbox.', ...devLinks({ verificationUrl }) });
});
