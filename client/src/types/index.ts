export type MessageType = 'text' | 'image' | 'video' | 'audio' | 'file' | 'system';

export interface UserSettings {
  theme: 'light' | 'dark' | 'system';
  language: 'en' | 'hi' | 'es' | 'mr';
  notifications: {
    messages: boolean;
    groups: boolean;
    sound: boolean;
    browserPush: boolean;
  };
  privacy: {
    showOnlineStatus: boolean;
    showLastSeen: boolean;
    readReceipts: boolean;
    allowSearchByEmail: boolean;
  };
}

export interface User {
  _id: string;
  fullName: string;
  username: string;
  profilePicture: string;
  bio: string;
  status: 'online' | 'offline';
  lastSeen: string | null;
  role: 'user' | 'admin';
  createdAt?: string;
  email?: string;
  emailVerified?: boolean;
  accountStatus?: string;
  settings?: UserSettings;
  blocked?: string[];
}

export interface UserSummary {
  _id: string;
  fullName: string;
  username: string;
  profilePicture: string;
  bio: string;
  status: 'online' | 'offline';
  lastSeen: string | null;
  role?: string;
  createdAt?: string;
  isContact?: boolean;
  isBlockedByMe?: boolean;
}

export interface Participant extends UserSummary {
  memberRole: 'admin' | 'member';
  joinedAt: string;
}

export interface MessageAttachment {
  url: string;
  publicId?: string;
  name: string;
  size: number;
  mimeType: string;
}

export interface ReplyPreview {
  _id: string;
  content: string;
  messageType: MessageType;
  attachmentName: string;
  sender: { _id: string; fullName: string; username: string } | null;
  deleted: boolean;
}

export interface MessageReaction {
  emoji: string;
  users: string[];
}

export interface Message {
  _id: string;
  conversationId: string;
  senderId: { _id: string; fullName: string; username: string; profilePicture: string };
  messageType: MessageType;
  content: string;
  attachmentUrl: string;
  attachment: MessageAttachment | null;
  replyTo: ReplyPreview | null;
  reactions: MessageReaction[];
  deliveredTo: string[];
  readBy: string[];
  clientId: string | null;
  editedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** client-side flags for optimistic messages */
  pending?: boolean;
  failed?: boolean;
}

export interface LastMessage {
  _id: string;
  senderId: string | null;
  senderName: string;
  messageType: MessageType;
  content: string;
  attachmentName: string;
  deleted: boolean;
  createdAt: string;
}

export interface Conversation {
  _id: string;
  isGroup: boolean;
  groupName: string;
  groupImage: string;
  groupDescription: string;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  otherUser: UserSummary | null;
  participants: Participant[];
  lastMessage: LastMessage | null;
  mySettings: {
    role: 'admin' | 'member';
    muted: boolean;
    archived: boolean;
    pinned: boolean;
    lastReadAt: string | null;
    joinedAt: string | null;
  };
  unreadCount: number;
  blocked: boolean;
  blockedByOther: boolean;
  isOnline?: boolean;
}

export interface AppNotification {
  _id: string;
  type: 'message' | 'group' | 'mention' | 'system';
  title: string;
  message: string;
  conversationId: string | null;
  messageId: string | null;
  actorId: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface UploadedFile {
  url: string;
  publicId: string;
  name: string;
  size: number;
  mimeType: string;
  kind: 'image' | 'video' | 'audio' | 'file';
  messageType: 'image' | 'video' | 'audio' | 'file';
}

export interface PresenceEntry {
  online: boolean;
  lastSeen: string | null;
}

export interface AdminUser {
  _id: string;
  fullName: string;
  username: string;
  email: string;
  profilePicture: string;
  role: 'user' | 'admin';
  accountStatus: 'active' | 'suspended' | 'deleted';
  emailVerified: boolean;
  status: 'online' | 'offline';
  lastSeen: string | null;
  createdAt: string;
}

export interface AdminReport {
  _id: string;
  reason: string;
  details: string;
  status: 'open' | 'resolved' | 'dismissed';
  conversationId: string | null;
  createdAt: string;
  reviewedAt: string | null;
  reporter: { _id: string; fullName: string; username: string; email: string } | null;
  reportedUser: { _id: string; fullName: string; username: string; email: string; accountStatus: string } | null;
}

export interface AdminStats {
  totals: {
    totalUsers: number;
    activeUsers: number;
    suspendedUsers: number;
    onlineUsers: number;
    totalConversations: number;
    groupConversations: number;
    directConversations: number;
    totalMessages: number;
    messagesToday: number;
    newUsers7d: number;
    totalReports: number;
    openReports: number;
  };
  daily: { date: string; messages: number; newUsers: number }[];
  generatedAt: string;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  pages: number;
}
