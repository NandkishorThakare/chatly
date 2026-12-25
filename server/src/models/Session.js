import crypto from 'node:crypto';
import mongoose from 'mongoose';

/**
 * Server-side session referenced by the JWT (`sid`). Deleting the document
 * invalidates the token immediately (used for logout, password reset, etc.).
 */
const sessionSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => crypto.randomUUID() },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    userAgent: { type: String, default: '', maxlength: 300 },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

// MongoDB TTL index removes expired sessions automatically.
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Session = mongoose.model('Session', sessionSchema);
