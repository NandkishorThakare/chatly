import { clsx, type ClassValue } from 'clsx';
import type { LastMessage, MessageType } from '../types';

export const cn = (...inputs: ClassValue[]) => clsx(inputs);

export function getInitials(name?: string | null): string {
  const parts = String(name || '?')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const AVATAR_GRADIENTS = [
  'from-indigo-500 to-violet-500',
  'from-sky-500 to-blue-600',
  'from-emerald-500 to-teal-500',
  'from-amber-500 to-orange-500',
  'from-rose-500 to-pink-500',
  'from-fuchsia-500 to-purple-600',
  'from-cyan-500 to-sky-600',
];

export function avatarGradient(seed?: string | null): string {
  const text = String(seed || 'chatly');
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) | 0;
  return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length];
}

const toDate = (value?: string | Date | null): Date | null => {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

export function isSameDay(a: string | Date, b: string | Date): boolean {
  const da = toDate(a);
  const db = toDate(b);
  if (!da || !db) return false;
  return da.getFullYear() === db.getFullYear() && da.getMonth() === db.getMonth() && da.getDate() === db.getDate();
}

export function formatTime(value?: string | Date | null): string {
  const d = toDate(value);
  if (!d) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatDayLabel(value: string | Date): string {
  const d = toDate(value);
  if (!d) return '';
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(d, now)) return 'Today';
  if (isSameDay(d, yesterday)) return 'Yesterday';
  const sameYear = d.getFullYear() === now.getFullYear();
  return d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
}

export function formatRelative(value?: string | Date | null): string {
  const d = toDate(value);
  if (!d) return '';
  const diff = Date.now() - d.getTime();
  if (diff < 60_000) return 'Just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  if (diff < 172_800_000) return 'Yesterday';
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString([], { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
}

/** Short timestamp for conversation list rows. */
export function formatListTime(value?: string | Date | null): string {
  const d = toDate(value);
  if (!d) return '';
  const now = new Date();
  if (isSameDay(d, now)) return formatTime(d);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(d, yesterday)) return 'Yesterday';
  return d.toLocaleDateString([], { day: '2-digit', month: '2-digit', year: d.getFullYear() === now.getFullYear() ? undefined : '2-digit' });
}

export function formatLastSeen(value?: string | null): string {
  const d = toDate(value);
  if (!d) return 'Offline';
  const diff = Date.now() - d.getTime();
  if (diff < 60_000) return 'Last seen just now';
  if (diff < 3_600_000) return `Last seen ${Math.floor(diff / 60_000)} min ago`;
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(d, now)) return `Last seen today at ${formatTime(d)}`;
  if (isSameDay(d, yesterday)) return `Last seen yesterday at ${formatTime(d)}`;
  return `Last seen ${d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

export function formatMemberSince(value?: string | null): string {
  const d = toDate(value);
  if (!d) return '';
  return d.toLocaleDateString([], { month: 'long', year: 'numeric' });
}

export function formatFileSize(bytes?: number | null): string {
  if (bytes === null || bytes === undefined) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function truncate(text: string, max = 80): string {
  if (!text) return '';
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export function previewForType(type: MessageType, content: string, attachmentName = ''): string {
  switch (type) {
    case 'image':
      return content ? `📷 ${content}` : '📷 Photo';
    case 'video':
      return content ? `🎥 ${content}` : '🎥 Video';
    case 'audio':
      return '🎤 Voice message';
    case 'file':
      return `📎 ${attachmentName || 'File'}`;
    case 'system':
      return content;
    default:
      return content;
  }
}

/** Sidebar preview line for a conversation's last message. */
export function conversationPreview(conv: { lastMessage: LastMessage | null; isGroup: boolean; mySettings: { role: string } }, myId: string): string {
  const lm = conv.lastMessage;
  if (!lm) return 'No messages yet — say hello!';
  if (lm.deleted) return 'This message was deleted';
  const body = previewForType(lm.messageType, lm.content, lm.attachmentName);
  const mine = lm.senderId === myId;
  const prefix = mine ? 'You: ' : conv.isGroup && lm.senderName ? `${lm.senderName.split(' ')[0]}: ` : '';
  return `${prefix}${body}`;
}

export function messagePreviewLine(msg: { messageType: MessageType; content: string; attachment?: { name?: string } | null; deletedAt?: string | null }): string {
  if (msg.deletedAt) return 'This message was deleted';
  return previewForType(msg.messageType, msg.content, msg.attachment?.name || '');
}

/** Plays a short notification chime using the Web Audio API (no audio asset needed). */
export function playBeep(): void {
  try {
    const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    const ctx = new AudioCtor();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.1, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.24);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
    osc.onended = () => ctx.close().catch(() => {});
  } catch {
    /* audio not available */
  }
}

export const ALLOWED_UPLOAD_EXTENSIONS = [
  'jpg', 'jpeg', 'png', 'gif', 'webp', 'mp4', 'webm', 'mov', 'mp3', 'wav', 'ogg', 'm4a',
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv', 'zip',
];

export const MAX_UPLOAD_MB = 25;

export const ACCEPT_ATTR = ALLOWED_UPLOAD_EXTENSIONS.map((e) => `.${e}`).join(',');
