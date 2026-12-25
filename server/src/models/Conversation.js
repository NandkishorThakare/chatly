import mongoose from 'mongoose';

export const PARTICIPANT_ROLES = ['member', 'admin'];

const participantSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: PARTICIPANT_ROLES, default: 'member' },
    muted: { type: Boolean, default: false },
    archived: { type: Boolean, default: false },
    pinned: { type: Boolean, default: false },
    joinedAt: { type: Date, default: Date.now },
    lastReadAt: { type: Date, default: null },
  },
  { _id: false }
);

const lastMessageSchema = new mongoose.Schema(
  {
    messageId: { type: mongoose.Schema.Types.ObjectId, ref: 'Message' },
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    senderName: { type: String, default: '' },
    messageType: { type: String, default: 'text' },
    content: { type: String, default: '' },
    attachmentName: { type: String, default: '' },
    deleted: { type: Boolean, default: false },
    createdAt: { type: Date },
  },
  { _id: false }
);

const conversationSchema = new mongoose.Schema(
  {
    participants: {
      type: [participantSchema],
      validate: {
        validator: (v) => Array.isArray(v) && v.length >= 2,
        message: 'A conversation needs at least two participants',
      },
      required: true,
    },
    isGroup: { type: Boolean, default: false },
    groupName: { type: String, trim: true, maxlength: 60, default: '' },
    groupImage: { type: String, default: '' },
    groupDescription: { type: String, trim: true, maxlength: 250, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    // "idA:idB" (sorted) for one-to-one conversations, guarantees uniqueness
    dmKey: { type: String, unique: true, sparse: true },
    lastMessage: { type: lastMessageSchema, default: null },
  },
  { timestamps: true }
);

conversationSchema.index({ 'participants.user': 1, updatedAt: -1 });
conversationSchema.index({ 'participants.user': 1, isGroup: 1 });

export const Conversation = mongoose.model('Conversation', conversationSchema);
