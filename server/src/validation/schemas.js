import { z } from 'zod';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const email = z.string().trim().toLowerCase().email('Please enter a valid email address').max(254);

const password = z
  .string()
  .min(8, 'Password must be at least 8 characters long')
  .max(72, 'Password must be at most 72 characters long')
  .regex(/[A-Za-z]/, 'Password must include at least one letter')
  .regex(/\d/, 'Password must include at least one number');

const page = z.coerce.number().int().min(1).max(100000).optional();
const limit = (max = 50) => z.coerce.number().int().min(1).max(max).optional();

/* ───────────────────────────── Auth ───────────────────────────── */

export const registerSchema = {
  body: z
    .object({
      fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(80, 'Full name is too long'),
      username: z
        .string()
        .trim()
        .toLowerCase()
        .min(3, 'Username must be at least 3 characters')
        .max(24, 'Username must be at most 24 characters')
        .regex(/^[a-z0-9_.]+$/, 'Username may only contain letters, numbers, dots and underscores'),
      email,
      password,
      confirmPassword: z.string(),
    })
    .refine((d) => d.password === d.confirmPassword, {
      message: 'Passwords do not match',
      path: ['confirmPassword'],
    }),
};

export const loginSchema = {
  body: z.object({
    email: z.string().trim().toLowerCase().min(1, 'Email is required'),
    password: z.string().min(1, 'Password is required').max(72),
    remember: z.boolean().optional().default(false),
  }),
};

export const forgotPasswordSchema = {
  body: z.object({ email }),
};

export const resetPasswordSchema = {
  body: z
    .object({
      token: z.string().min(10, 'Reset token is missing or invalid'),
      password,
      confirmPassword: z.string(),
    })
    .refine((d) => d.password === d.confirmPassword, {
      message: 'Passwords do not match',
      path: ['confirmPassword'],
    }),
};

export const tokenBodySchema = {
  body: z.object({ token: z.string().min(10, 'Token is missing or invalid').max(256) }),
};

/* ───────────────────────────── Users ───────────────────────────── */

export const updateProfileSchema = {
  body: z
    .object({
      fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(80).optional(),
      username: z
        .string()
        .trim()
        .toLowerCase()
        .min(3, 'Username must be at least 3 characters')
        .max(24, 'Username must be at most 24 characters')
        .regex(/^[a-z0-9_.]+$/, 'Username may only contain letters, numbers, dots and underscores')
        .optional(),
      bio: z.string().trim().max(200, 'Bio must be at most 200 characters').optional(),
      profilePicture: z.string().max(500).optional(),
    })
    .refine((d) => Object.keys(d).length > 0, { message: 'Nothing to update' }),
};

export const changePasswordSchema = {
  body: z
    .object({
      currentPassword: z.string().min(1, 'Current password is required'),
      newPassword: password,
      confirmPassword: z.string(),
    })
    .refine((d) => d.newPassword === d.confirmPassword, {
      message: 'Passwords do not match',
      path: ['confirmPassword'],
    }),
};

export const updateSettingsSchema = {
  body: z
    .object({
      theme: z.enum(['light', 'dark', 'system']).optional(),
      language: z.enum(['en', 'hi', 'es', 'mr']).optional(),
      notifications: z
        .object({
          messages: z.boolean().optional(),
          groups: z.boolean().optional(),
          sound: z.boolean().optional(),
          browserPush: z.boolean().optional(),
        })
        .optional(),
      privacy: z
        .object({
          showOnlineStatus: z.boolean().optional(),
          showLastSeen: z.boolean().optional(),
          readReceipts: z.boolean().optional(),
          allowSearchByEmail: z.boolean().optional(),
        })
        .optional(),
    })
    .refine((d) => Object.keys(d).length > 0, { message: 'Nothing to update' }),
};

export const deleteAccountSchema = {
  body: z.object({ password: z.string().min(1, 'Password is required') }),
};

export const searchUsersQuerySchema = {
  query: z.object({
    q: z.string().trim().min(1, 'Search query is required').max(60),
    limit: limit(30),
  }),
};

export const userIdParamSchema = {
  params: z.object({ id: objectId }),
};

/* ───────────────────────────── Contacts ───────────────────────────── */

export const addContactSchema = {
  body: z.object({ contactId: objectId }),
};

export const contactParamSchema = {
  params: z.object({ contactId: objectId }),
};

export const reportSchema = {
  body: z.object({
    reportedUserId: objectId,
    reason: z.enum(['spam', 'harassment', 'inappropriate', 'impersonation', 'scam', 'other']),
    details: z.string().trim().max(1000, 'Details must be at most 1000 characters').optional().default(''),
    conversationId: objectId.optional(),
  }),
};

/* ───────────────────────────── Conversations ───────────────────────────── */

export const createConversationSchema = {
  body: z.discriminatedUnion('isGroup', [
    z.object({ isGroup: z.literal(false), userId: objectId }),
    z.object({
      isGroup: z.literal(true),
      groupName: z.string().trim().min(1, 'Group name is required').max(60, 'Group name must be at most 60 characters'),
      memberIds: z.array(objectId).min(1, 'Add at least one member').max(100, 'A group can have at most 100 members'),
      groupDescription: z.string().trim().max(250, 'Description must be at most 250 characters').optional(),
      groupImage: z.string().max(500).optional(),
    }),
  ]),
};

export const conversationIdParamSchema = {
  params: z.object({ id: objectId }),
};

export const updateConversationSchema = {
  params: z.object({ id: objectId }),
  body: z
    .object({
      groupName: z.string().trim().min(1, 'Group name is required').max(60).optional(),
      groupDescription: z.string().trim().max(250).optional(),
      groupImage: z.string().max(500).optional(),
    })
    .refine((d) => Object.keys(d).length > 0, { message: 'Nothing to update' }),
};

export const conversationSettingsSchema = {
  params: z.object({ id: objectId }),
  body: z
    .object({
      muted: z.boolean().optional(),
      archived: z.boolean().optional(),
      pinned: z.boolean().optional(),
    })
    .refine((d) => Object.keys(d).length > 0, { message: 'Nothing to update' }),
};

export const addMembersSchema = {
  params: z.object({ id: objectId }),
  body: z.object({
    userIds: z.array(objectId).min(1, 'Select at least one user').max(50, 'Too many users at once'),
  }),
};

export const memberParamSchema = {
  params: z.object({ id: objectId, userId: objectId }),
};

export const memberRoleSchema = {
  params: z.object({ id: objectId, userId: objectId }),
  body: z.object({ role: z.enum(['admin', 'member']) }),
};

/* ───────────────────────────── Messages ───────────────────────────── */

const attachmentSchema = z.object({
  url: z.string().min(1).max(2000),
  publicId: z.string().max(300).optional().default(''),
  name: z.string().trim().max(255).optional().default('Attachment'),
  size: z.number().nonnegative().max(200 * 1024 * 1024).optional().default(0),
  mimeType: z.string().max(120).optional().default(''),
});

export const createMessageSchema = {
  params: z.object({ id: objectId }),
  body: z
    .object({
      content: z.string().max(4000, 'Message is too long (max 4000 characters)').optional().default(''),
      messageType: z.enum(['text', 'image', 'video', 'audio', 'file']).optional().default('text'),
      attachmentUrl: z.string().max(2000).optional(),
      attachment: attachmentSchema.optional(),
      replyTo: objectId.nullable().optional(),
      clientId: z.string().min(1).max(64).optional(),
    })
    .superRefine((d, ctx) => {
      if (d.messageType === 'text') {
        if (!d.content.trim()) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['content'], message: 'Message cannot be empty' });
        }
      } else if (!d.attachment?.url && !d.attachmentUrl) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['attachment'], message: 'Attachment is required' });
      }
    }),
};

export const messageIdParamSchema = {
  params: z.object({ id: objectId }),
};

export const editMessageSchema = {
  params: z.object({ id: objectId }),
  body: z.object({
    content: z.string().trim().min(1, 'Message cannot be empty').max(4000, 'Message is too long'),
  }),
};

export const reactionSchema = {
  params: z.object({ id: objectId }),
  body: z.object({ emoji: z.string().trim().min(1, 'Emoji is required').max(16, 'Invalid emoji') }),
};

export const forwardSchema = {
  params: z.object({ id: objectId }),
  body: z.object({
    conversationIds: z.array(objectId).min(1, 'Choose at least one conversation').max(10, 'You can forward to at most 10 chats at once'),
  }),
};

export const messagesQuerySchema = {
  params: z.object({ id: objectId }),
  query: z.object({
    limit: limit(50),
    before: z.string().datetime({ offset: true }).optional(),
  }),
};

export const searchMessagesQuerySchema = {
  query: z.object({
    q: z.string().trim().min(1, 'Enter something to search for').max(100),
    conversationId: objectId.optional(),
    limit: limit(50),
  }),
};

/* ───────────────────────────── Notifications / Admin ───────────────────────────── */

export const paginationQuerySchema = {
  query: z.object({ page, limit: limit(50) }),
};

export const notificationIdParamSchema = {
  params: z.object({ id: objectId }),
};

export const adminUsersQuerySchema = {
  query: z.object({
    q: z.string().trim().max(60).optional(),
    status: z.enum(['active', 'suspended', 'deleted']).optional(),
    role: z.enum(['user', 'admin']).optional(),
    page,
    limit: limit(50),
  }),
};

export const adminUpdateUserSchema = {
  params: z.object({ id: objectId }),
  body: z
    .object({
      accountStatus: z.enum(['active', 'suspended']).optional(),
      role: z.enum(['user', 'admin']).optional(),
    })
    .refine((d) => Object.keys(d).length > 0, { message: 'Nothing to update' }),
};

export const adminReportsQuerySchema = {
  query: z.object({
    status: z.enum(['open', 'resolved', 'dismissed']).optional(),
    page,
    limit: limit(50),
  }),
};

export const adminUpdateReportSchema = {
  params: z.object({ id: objectId }),
  body: z.object({ status: z.enum(['open', 'resolved', 'dismissed']) }),
};
