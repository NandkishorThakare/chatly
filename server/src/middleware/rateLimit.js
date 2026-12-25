import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

const factor = env.isTest ? 25 : 1;

const handler = (req, res) => {
  res.status(429).json({ message: 'Too many requests. Please slow down and try again in a few minutes.' });
};

/** General API limiter */
export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 900 * factor,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler,
});

/** Stricter limiter for authentication endpoints (brute-force protection) */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40 * factor,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skipSuccessfulRequests: false,
  handler,
});

/** Upload limiter */
export const uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 150 * factor,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler,
});

/** Message creation limiter (anti-spam for REST sends) */
export const messageLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120 * factor,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler,
});
