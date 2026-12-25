import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

const BCRYPT_ROUNDS = 12;

export const randomToken = () => crypto.randomBytes(32).toString('hex');

export const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

export const hashPassword = (password) => bcrypt.hash(password, BCRYPT_ROUNDS);

export const verifyPassword = (password, hash) => bcrypt.compare(password, hash);

export const signAccessToken = (userId, sessionId, expiresAt) => {
  const seconds = Math.max(1, Math.floor((expiresAt.getTime() - Date.now()) / 1000));
  return jwt.sign({ sub: String(userId), sid: String(sessionId) }, env.jwtSecret, {
    expiresIn: seconds,
    issuer: 'chatly',
  });
};

export const verifyAccessToken = (token) => jwt.verify(token, env.jwtSecret, { issuer: 'chatly' });
