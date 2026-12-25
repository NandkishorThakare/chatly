import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, '../..');

dotenv.config({ path: path.join(serverRoot, '.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';
const isTest = nodeEnv === 'test';

const jwtSecret = process.env.JWT_SECRET || (isProd ? '' : 'dev-only-insecure-jwt-secret-change-me');
if (isProd) {
  if (!jwtSecret || jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must be set to a strong secret (32+ characters) in production');
  }
  if (!process.env.CLIENT_URL) {
    throw new Error('CLIENT_URL must be set in production');
  }
}

const parseList = (value) =>
  (value || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

const clientUrls = parseList(process.env.CLIENT_URL || 'http://localhost:5173');

export const env = {
  nodeEnv,
  isProd,
  isTest,
  port: Number(process.env.PORT) || 5000,
  clientUrl: clientUrls[0] || 'http://localhost:5173',
  clientUrls,
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/chatly',
  jwtSecret,
  sessionDays: Number(process.env.SESSION_DAYS) || 1,
  rememberSessionDays: Number(process.env.REMEMBER_SESSION_DAYS) || 30,
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB) || 25,
  storageDriver: (process.env.STORAGE_DRIVER || 'local').toLowerCase(),
  uploadDir: process.env.UPLOAD_DIR || path.join(serverRoot, 'uploads'),
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT) || 587,
    secure: String(process.env.SMTP_SECURE || 'false') === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.EMAIL_FROM || 'Chatly <no-reply@chatly.local>',
  },
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  },
  admin: {
    email: (process.env.ADMIN_EMAIL || '').toLowerCase().trim(),
    password: process.env.ADMIN_PASSWORD || '',
    username: (process.env.ADMIN_USERNAME || 'admin').toLowerCase().trim(),
    fullName: process.env.ADMIN_FULL_NAME || 'Chatly Admin',
  },
  appName: 'Chatly',
  verificationTokenTtlMs: 24 * 60 * 60 * 1000,
  resetTokenTtlMs: 60 * 60 * 1000,
};
