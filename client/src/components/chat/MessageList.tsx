import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, ChevronUp, MessageSquareText } from 'lucide-react';
import { cn, formatDayLabel, isSameDay } from '../../lib/utils';
import type { Conversation, Message } from '../../types';
import { Button, EmptyState, Skeleton } from '../ui';
import { MessageBubble } from './MessageBubble';
import type { TypingUser } from '../../context/ChatContext';

export interface MessageListProps {
  conversation: Conversation;
  messages: Message[];
  loading: boolean;
  hasMore: boolean;
  loadingOlder: boolean;
  typingUsers: TypingUser[];
  currentUserId: string;
  highlightedId?: string | null;
  onLoadOlder: () => void;
  onReply: (message: Message) => void;
  onEdit: (message: Message) => void;
  onDelete: (message: Message) => void;
  onForward: (message: Message) => void;
  onReact: (message: Message, emoji: string) => void;
  onJumpTo: (messageId: string) => void;
}

function typingLabel(users: TypingUser[]): string {
  if (users.length === 0) return '';
  if (users.length === 1) return `${users[0].fullName.split(' ')[0]} is typing`;
  if (users.length === 2) return `${users[0].fullName.split(' ')[0]} and ${users[1].fullName.split(' ')[0]} are typing`;
  return `${users[0].fullName.split(' ')[0]} and ${users.length - 1} others are typing`;
}

export function MessageList({
  conversation,
  messages,
  loading,
  hasMore,
  loadingOlder,
  typingUsers,
  currentUserId,
  highlightedId,
  onLoadOlder,
  onReply,
  onEdit,
  onDelete,
  onForward,
  onReact,
  onJumpTo,
}: MessageListProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [atBottom, setAtBottom] = useState(true);
  const atBottomRef = useRef(true);
  const prevFirstRef = useRef<string | null>(null);
  const prevLastRef = useRef<string | null>(null);
  const prevConvRef = useRef<string | null>(null);
  const prevHeightRef = useRef(0);
  const prevTopRef = useRef(0);

  const snapshot = {
    first: prevFirstRef.current,
    last: prevLastRef.current,
    conv: prevConvRef.current,
    height: prevHeightRef.current,
    top: prevTopRef.current,
  };

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const first = messages[0]?._id || null;
    const last = messages[messages.length - 1]?._id || null;

    if (snapshot.conv !== conversation._id) {
      el.scrollTop = el.scrollHeight;
      atBottomRef.current = true;
      setAtBottom(true);
    } else if (first && snapshot.first && first !== snapshot.first && last === snapshot.last) {
      // Older messages were prepended: keep the viewport where the user was reading.
      el.scrollTop = el.scrollHeight - snapshot.height + snapshot.top;
    } else if (last && last !== snapshot.last) {
      const lastMsg = messages[messages.length - 1];
      const isOwn = lastMsg?.senderId?._id === currentUserId;
      if (atBottomRef.current || isOwn) {
        el.scrollTop = el.scrollHeight;
        atBottomRef.current = true;
        setAtBottom(true);
      }
    }

    prevFirstRef.current = first;
    prevLastRef.current = last;
    prevConvRef.current = conversation._id;
    prevHeightRef.current = el.scrollHeight;
    prevTopRef.current = el.scrollTop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, conversation._id, currentUserId]);

  // Scroll to a highlighted message when the user clicks a reply preview.
  useLayoutEffect(() => {
    if (!highlightedId) return;
    const el = document.getElementById(`msg-${highlightedId}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [highlightedId]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distance < 140;
    atBottomRef.current = nearBottom;
    setAtBottom(nearBottom);
    prevHeightRef.current = el.scrollHeight;
    prevTopRef.current = el.scrollTop;
  };

  const scrollToBottom = () => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    atBottomRef.current = true;
    setAtBottom(true);
  };

  const isGroup = conversation.isGroup;
  const myRole = conversation.mySettings?.role;

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="chat-surface h-full overflow-y-auto overscroll-contain px-2 py-4 scrollbar-thin sm:px-5"
        role="log"
        aria-label="Message history"
      >
        {loading && messages.length === 0 ? (
          <div className="mx-auto flex max-w-3xl flex-col gap-4 py-4">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className={cn('flex items-end gap-2', i % 2 === 1 ? 'justify-end' : 'justify-start')}>
                {i % 2 === 0 && <Skeleton className="h-8 w-8 rounded-full" />}
                <Skeleton className={cn('h-14 rounded-2xl', i % 2 === 0 ? 'w-52 sm:w-72' : 'w-44 sm:w-60')} />
              </div>
            ))}
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full items-center justify-center">
            <EmptyState
              icon={MessageSquareText}
              title="No messages yet"
              description={
                conversation.isGroup
                  ? 'This is the beginning of the group conversation. Say hello to get things started!'
                  : `Say hello to ${conversation.otherUser?.fullName || 'start the conversation'}.`
              }
              className="py-0"
            />
          </div>
        ) : (
          <div className="mx-auto flex max-w-3xl flex-col gap-2.5">
            {hasMore && (
              <div className="flex justify-center pb-2 pt-1">
                <Button variant="outline" size="sm" onClick={onLoadOlder} loading={loadingOlder} leftIcon={<ChevronUp className="h-4 w-4" />}>
                  {loadingOlder ? 'Loading…' : 'Load earlier messages'}
                </Button>
              </div>
            )}
            {!hasMore && messages.length > 5 && (
              <p className="pb-2 text-center text-xs text-slate-400 dark:text-slate-500">Beginning of the conversation</p>
            )}

            {messages.map((message, index) => {
              const prev = index > 0 ? messages[index - 1] : null;
              const showDate = !prev || !isSameDay(prev.createdAt, message.createdAt);
              const isOwn = message.senderId?._id === currentUserId;
              const sameSenderAsPrev = prev && prev.senderId?._id === message.senderId?._id;
              const showAvatar = message.messageType === 'system' ? false : isGroup ? !sameSenderAsPrev : true;

              return (
                <div key={message._id} className={cn(showDate && 'mt-3 first:mt-0')}>
                  {showDate && (
                    <div className="my-3 flex items-center justify-center">
                      <span className="rounded-full border border-slate-200/80 bg-white/90 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500 shadow-sm backdrop-blur dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-400">
                        {formatDayLabel(message.createdAt)}
                      </span>
                    </div>
                  )}
                  <MessageBubble
                    message={message}
                    isOwn={isOwn}
                    isGroup={isGroup}
                    currentUserId={currentUserId}
                    showAvatar={showAvatar}
                    canDelete={isGroup && myRole === 'admin'}
                    highlighted={highlightedId === message._id}
                    onReply={onReply}
                    onEdit={onEdit}
                    onDelete={onDelete}
                    onForward={onForward}
                    onReact={onReact}
                    onJumpTo={onJumpTo}
                  />
                </div>
              );
            })}

            {typingUsers.length > 0 && (
              <div className="flex items-center gap-2.5 px-1 pt-1">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
                  <span className="flex items-end gap-0.5">
                    <span className="h-1.5 w-1.5 animate-bounce-dot rounded-full bg-indigo-500" />
                    <span className="h-1.5 w-1.5 animate-bounce-dot rounded-full bg-indigo-500 [animation-delay:0.15s]" />
                    <span className="h-1.5 w-1.5 animate-bounce-dot rounded-full bg-indigo-500 [animation-delay:0.3s]" />
                  </span>
                </div>
                <span className="rounded-2xl rounded-bl-md bg-white px-3 py-2 text-xs font-medium text-slate-500 shadow-sm ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-700">
                  {typingLabel(typingUsers)}
                </span>
              </div>
            )}
            <div className="h-1" />
          </div>
        )}
      </div>

      {!atBottom && messages.length > 0 && (
        <button
          type="button"
          onClick={scrollToBottom}
          aria-label="Scroll to latest messages"
          className="absolute bottom-4 right-4 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white text-slate-600 shadow-lg ring-1 ring-slate-200 transition hover:bg-slate-50 hover:text-indigo-600 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-700"
        >
          <ArrowDown className="h-5 w-5" />
        </button>
      )}
    </div>
  );
}
