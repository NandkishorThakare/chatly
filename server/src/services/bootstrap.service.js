import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { hashPassword, randomToken } from '../utils/crypto.js';

/**
 * Creates (or promotes) the bootstrap admin defined by ADMIN_EMAIL /
 * ADMIN_PASSWORD environment variables. Safe to run on every startup.
 */
export async function ensureAdmin() {
  const { email, password, username, fullName } = env.admin;
  if (!email || !password) return null;

  if (password.length < 8) {
    console.warn('[admin] ADMIN_PASSWORD must be at least 8 characters — skipping admin bootstrap');
    return null;
  }

  let admin = await User.findOne({ email });
  if (admin) {
    let changed = false;
    if (admin.role !== 'admin') {
      admin.role = 'admin';
      changed = true;
    }
    if (admin.accountStatus !== 'active') {
      admin.accountStatus = 'active';
      changed = true;
    }
    if (changed) await admin.save();
    return admin;
  }

  // Make sure the username is free; fall back to a random suffix.
  let finalUsername = username;
  if (await User.exists({ username: finalUsername })) {
    finalUsername = `${username.slice(0, 16)}_${randomToken().slice(0, 4)}`;
  }

  admin = await User.create({
    fullName,
    username: finalUsername,
    email,
    passwordHash: await hashPassword(password),
    role: 'admin',
    emailVerified: true,
  });
  console.log(`[admin] Bootstrap admin account created: ${admin.email}`);
  return admin;
}
