import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCheck,
  Copy,
  Download,
  FileText,
  Forward,
  MoreHorizontal,
  Pencil,
  Reply,
  SmilePlus,
  Trash2,
  X,
} from 'lucide-react';
import { resolveMediaUrl } from '../../lib/api';
import { cn, formatFileSize, formatTime } from '../../lib/utils';
import type { Message } from '../../types';
import { Avatar } from '../ui';

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🔥', '🎉'];

export interface MessageBubbleProps {
  message: Message;
  isOwn: boolean;
  isGroup: boolean;
  currentUserId: string;
  showAvatar?: boolean;
  canDelete?: boolean;
  highlighted?: boolean;
  onReply: (message: Message) => void;
  onEdit: (message: Message) => void;
  onDelete: (message: Message) => void;
  onForward: (message: Message) => void;
  onReact: (message: Message, emoji: string) => void;
  onJumpTo?: (messageId: string) => void;
}

export function MessageBubble({
  message,
  isOwn,
  isGroup,
  currentUserId,
  showAvatar = true,
  canDelete = false,
  highlighted = false,
  onReply,
  onEdit,
  onDelete,
  onForward,
  onReact,
  onJumpTo,
}: MessageBubbleProps) {
  const [menu, setMenu] = useState<'none' | 'react' | 'actions'>('none');
  const [copied, setCopied] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (menu === 'none') return;
    const onDocClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setMenu('none');
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenu('none');
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  if (message.messageType === 'system') {
    return (
      <div id={`msg-${message._id}`} className="my-3 flex justify-center px-4">
        <span className="rounded-full bg-slate-200/70 px-3 py-1 text-center text-xs font-medium text-slate-600 dark:bg-slate-800/80 dark:text-slate-400">
          {message.content}
        </span>
      </div>
    );
  }

  const deleted = Boolean(message.deletedAt);
  const attachment = deleted ? null : message.attachment;
  const attachmentUrl = attachment ? resolveMediaUrl(attachment.url || message.attachmentUrl) : '';
  const showName = isGroup && !isOwn;
  const othersRead = message.readBy?.some((id) => id !== currentUserId);
  const othersDelivered = message.deliveredTo?.some((id) => id !== currentUserId);
  const otherReadersCount = (message.readBy || []).filter((id) => id !== currentUserId).length;

  const closeMenu = () => setMenu('none');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content || '');
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard access denied */
    }
    closeMenu();
  };

  return (
    <div
      id={`msg-${message._id}`}
      className={cn('group flex w-full gap-2 px-1 sm:gap-2.5', isOwn ? 'justify-end' : 'justify-start')}
    >
      {!isOwn && showAvatar && (
        <div className="w-8 shrink-0 self-end">
          {showName ? (
            <Avatar user={message.senderId} size="xs" />
          ) : (
            <span className="block h-8 w-8" aria-hidden="true" />
          )}
        </div>
      )}
      {!isOwn && !showAvatar && <span className="block w-8 shrink-0" aria-hidden="true" />}

      <div className={cn('relative flex max-w-[85%] flex-col sm:max-w-[72%]', isOwn ? 'items-end' : 'items-start')}>
        <div
          ref={containerRef}
          className={cn(
            'relative rounded-2xl px-3 py-2 text-sm shadow-sm ring-1 transition',
            isOwn
              ? 'rounded-br-md bg-indigo-600 text-white ring-indigo-600/20 dark:bg-indigo-600'
              : 'rounded-bl-md bg-white text-slate-800 ring-slate-200/80 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700',
            highlighted && 'ring-2 ring-amber-400 ring-offset-2 ring-offset-white dark:ring-offset-slate-950',
            deleted && (isOwn ? 'bg-indigo-500/70' : 'bg-slate-100 dark:bg-slate-800/70')
          )}
        >
          {showName && (
            <p className="mb-0.5 text-xs font-bold text-indigo-600 dark:text-indigo-300">
              {message.senderId?.fullName || 'Unknown user'}
            </p>
          )}

          {message.replyTo && (
            <button
              type="button"
              onClick={() => message.replyTo && onJumpTo?.(message.replyTo._id)}
              className={cn(
                'mb-1.5 flex w-full max-w-full items-stretch gap-2 overflow-hidden rounded-lg px-2 py-1.5 text-left text-xs transition',
                isOwn ? 'bg-indigo-700/50 hover:bg-indigo-700/70' : 'bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-900/60 dark:hover:bg-slate-900'
              )}
            >
              <span className={cn('w-0.5 shrink-0 rounded-full', isOwn ? 'bg-indigo-200' : 'bg-indigo-500')} />
              <span className="min-w-0 flex-1">
                <span className={cn('block truncate font-semibold', isOwn ? 'text-indigo-100' : 'text-indigo-600 dark:text-indigo-300')}>
                  {message.replyTo.sender?.fullName || 'Unknown user'}
                </span>
                <span className={cn('block truncate', isOwn ? 'text-indigo-100/80' : 'text-slate-500 dark:text-slate-400')}>
                  {message.replyTo.deleted
                    ? 'This message was deleted'
                    : message.replyTo.messageType === 'image'
                      ? '📷 Photo'
                      : message.replyTo.messageType === 'video'
                        ? '🎥 Video'
                        : message.replyTo.messageType === 'audio'
                          ? '🎤 Voice message'
                          : message.replyTo.messageType === 'file'
                            ? `📎 ${message.replyTo.attachmentName || 'File'}`
                            : message.replyTo.content || 'Message'}
                </span>
              </span>
            </button>
          )}

          {deleted ? (
            <p className={cn('flex items-center gap-1.5 text-sm italic', isOwn ? 'text-indigo-100/90' : 'text-slate-500 dark:text-slate-400')}>
              <X className="h-3.5 w-3.5" /> This message was deleted
            </p>
          ) : (
            <>
              {attachment && (
                <div className={cn('overflow-hidden rounded-xl', message.content ? 'mb-2' : '')}>
                  {message.messageType === 'image' && (
                    <a href={attachmentUrl} target="_blank" rel="noreferrer" title="Open image">
                      <img
                        src={attachmentUrl}
                        alt={attachment.name || 'Shared image'}
                        loading="lazy"
                        className="max-h-80 w-auto max-w-full cursor-zoom-in rounded-xl bg-slate-100 object-contain dark:bg-slate-900"
                      />
                    </a>
                  )}
                  {message.messageType === 'video' && (
                    <video src={attachmentUrl} controls preload="metadata" className="max-h-80 w-full max-w-full rounded-xl bg-black" />
                  )}
                  {message.messageType === 'audio' && (
                    <audio src={attachmentUrl} controls preload="metadata" className="h-10 w-64 max-w-full" />
                  )}
                  {message.messageType === 'file' && (
                    <a
                      href={attachmentUrl}
                      download={attachment.name}
                      target="_blank"
                      rel="noreferrer"
                      className={cn(
                        'flex items-center gap-3 rounded-xl px-3 py-2.5 transition',
                        isOwn ? 'bg-indigo-700/50 hover:bg-indigo-700/70' : 'bg-slate-100 hover:bg-slate-200/70 dark:bg-slate-900/60 dark:hover:bg-slate-900'
                      )}
                    >
                      <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-lg', isOwn ? 'bg-indigo-500/60' : 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300')}>
                        <FileText className="h-5 w-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{attachment.name}</span>
                        <span className={cn('block text-xs', isOwn ? 'text-indigo-100/80' : 'text-slate-500 dark:text-slate-400')}>
                          {formatFileSize(attachment.size)}
                        </span>
                      </span>
                      <Download className="h-4 w-4 shrink-0 opacity-70" />
                    </a>
                  )}
                </div>
              )}

              {message.content && (
                <p className="whitespace-pre-wrap break-words leading-relaxed">{message.content}</p>
              )}
            </>
          )}

          <div
            className={cn(
              'mt-1 flex items-center justify-end gap-1.5 text-[10px] leading-none',
              isOwn ? 'text-indigo-100/80' : 'text-slate-400 dark:text-slate-500'
            )}
          >
            {message.editedAt && !deleted && <span className="italic">edited</span>}
            <span>{formatTime(message.createdAt)}</span>
            {isOwn && !deleted && (
              <span
                className={cn(othersRead ? 'text-sky-300' : 'text-indigo-100/80')}
                title={othersRead ? `Read${isGroup ? ` by ${otherReadersCount}` : ''}` : othersDelivered ? 'Delivered' : 'Sent'}
              >
                {othersRead ? <CheckCheck className="h-3.5 w-3.5" /> : othersDelivered ? <CheckCheck className="h-3.5 w-3.5 opacity-80" /> : <Check className="h-3.5 w-3.5" />}
              </span>
            )}
          </div>

          {/* Hover / touch action triggers */}
          {!deleted && (
            <div
              className={cn(
                'absolute -top-4 z-10 flex items-center gap-0.5 rounded-full border border-slate-200 bg-white p-0.5 opacity-100 shadow-sm transition sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 dark:border-slate-700 dark:bg-slate-900',
                isOwn ? 'left-0 -translate-x-1/2' : 'right-0 translate-x-1/2',
                menu !== 'none' && 'sm:opacity-100'
              )}
            >
              <button
                type="button"
                onClick={() => setMenu(menu === 'react' ? 'none' : 'react')}
                aria-label="React to message"
                className="flex h-7 w-7 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <SmilePlus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setMenu(menu === 'actions' ? 'none' : 'actions')}
                aria-label="Message actions"
                className="flex h-7 w-7 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>
            </div>
          )}

          {menu === 'react' && (
            <div
              className={cn(
                'absolute -top-12 z-20 flex animate-scale-in items-center gap-0.5 rounded-full border border-slate-200 bg-white px-1.5 py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900',
                isOwn ? 'right-0' : 'left-0'
              )}
            >
              {QUICK_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    onReact(message, emoji);
                    closeMenu();
                  }}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-lg transition hover:scale-110 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label={`React with ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

          {menu === 'actions' && (
            <div
              className={cn(
                'absolute top-8 z-20 w-44 animate-scale-in overflow-hidden rounded-xl border border-slate-200 bg-white py-1 text-slate-700 shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200',
                isOwn ? 'right-0' : 'left-0'
              )}
            >
              <MenuItem icon={Reply} label="Reply" onClick={() => { onReply(message); closeMenu(); }} />
              {message.content && (
                <MenuItem icon={copied ? Check : Copy} label={copied ? 'Copied!' : 'Copy text'} onClick={handleCopy} />
              )}
              {isOwn && message.messageType === 'text' && (
                <MenuItem icon={Pencil} label="Edit" onClick={() => { onEdit(message); closeMenu(); }} />
              )}
              <MenuItem icon={Forward} label="Forward" onClick={() => { onForward(message); closeMenu(); }} />
              {(isOwn || canDelete) && (
                <MenuItem
                  icon={Trash2}
                  label="Delete"
                  danger
                  onClick={() => {
                    onDelete(message);
                    closeMenu();
                  }}
                />
              )}
            </div>
          )}
        </div>

        {/* Reaction chips */}
        {message.reactions?.length > 0 && (
          <div className={cn('-mt-1.5 flex flex-wrap gap-1 px-1', isOwn ? 'justify-end' : 'justify-start')}>
            {message.reactions.map((reaction) => {
              const mine = reaction.users.includes(currentUserId);
              return (
                <button
                  key={reaction.emoji}
                  type="button"
                  onClick={() => onReact(message, reaction.emoji)}
                  title={`${reaction.users.length} reaction${reaction.users.length === 1 ? '' : 's'}`}
                  className={cn(
                    'flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-xs shadow-sm transition',
                    mine
                      ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-500/50 dark:bg-indigo-500/20 dark:text-indigo-200'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                  )}
                >
                  <span className="text-sm leading-none">{reaction.emoji}</span>
                  <span className="font-semibold leading-none">{reaction.users.length}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function MenuItem({
  icon: Icon,
  label,
  onClick,
  danger = false,
}: {
  icon: typeof Reply;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm transition',
        danger
          ? 'text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10'
          : 'hover:bg-slate-50 dark:hover:bg-slate-800'
      )}
    >
      <Icon className="h-4 w-4" />
      {label}
    </button>
  );
}
