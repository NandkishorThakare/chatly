import mongoose from 'mongoose';

const notificationPrefsSchema = new mongoose.Schema(
  {
    messages: { type: Boolean, default: true },
    groups: { type: Boolean, default: true },
    sound: { type: Boolean, default: true },
    browserPush: { type: Boolean, default: true },
  },
  { _id: false }
);

const privacyPrefsSchema = new mongoose.Schema(
  {
    showOnlineStatus: { type: Boolean, default: true },
    showLastSeen: { type: Boolean, default: true },
    readReceipts: { type: Boolean, default: true },
    allowSearchByEmail: { type: Boolean, default: true },
  },
  { _id: false }
);

const settingsSchema = new mongoose.Schema(
  {
    theme: { type: String, enum: ['light', 'dark', 'system'], default: 'light' },
    language: { type: String, enum: ['en', 'hi', 'es', 'mr'], default: 'en' },
    notifications: { type: notificationPrefsSchema, default: () => ({}) },
    privacy: { type: privacyPrefsSchema, default: () => ({}) },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    username: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      minlength: 3,
      maxlength: 24,
      match: [/^[a-z0-9_.]+$/, 'Username may only contain letters, numbers, dots and underscores'],
    },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // select: false -> never returned by default queries
    passwordHash: { type: String, required: true, select: false },
    profilePicture: { type: String, default: '' },
    bio: { type: String, default: '', maxlength: 200 },
    // Presence status (kept in sync with the socket layer)
    status: { type: String, enum: ['online', 'offline'], default: 'offline' },
    lastSeen: { type: Date, default: Date.now },
    // Account state used by the admin panel
    accountStatus: { type: String, enum: ['active', 'suspended', 'deleted'], default: 'active' },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    blocked: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    emailVerified: { type: Boolean, default: false },
    emailVerificationTokenHash: { type: String, select: false },
    emailVerificationExpires: { type: Date, select: false },
    passwordResetTokenHash: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },
    settings: { type: settingsSchema, default: () => ({}) },
  },
  { timestamps: true }
);

userSchema.index({ fullName: 'text', username: 'text' });

export const User = mongoose.model('User', userSchema);
