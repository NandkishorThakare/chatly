import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Bell, BellOff, Info, MoreVertical, Pin, Search, Users, X } from 'lucide-react';
import { resolveMediaUrl } from '../../lib/api';
import { cn, formatLastSeen } from '../../lib/utils';
import type { Conversation, PresenceEntry, UserSummary } from '../../types';
import { useChat } from '../../context/ChatContext';
import { Avatar } from '../ui';

export interface ChatHeaderProps {
  conversation: Conversation;
  presence?: PresenceEntry;
  onOpenInfo: () => void;
  onBack?: () => void;
  onSearch?: () => void;
}

export function ChatHeader({ conversation, presence, onOpenInfo, onBack, onSearch }: ChatHeaderProps) {
  const { updateConversationSettings } = useChat();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [menuOpen]);

  const other = conversation.otherUser;
  const online = conversation.isGroup ? false : Boolean(presence?.online ?? (other?.status === 'online' || conversation.isOnline));
  const lastSeen = presence?.lastSeen ?? other?.lastSeen ?? null;
  const activeCount = conversation.participants.filter((p) => p.status === 'online').length;

  let subtitle: string;
  if (conversation.isGroup) {
    const count = conversation.participants.length;
    subtitle = `${count} member${count === 1 ? '' : 's'}${activeCount > 0 ? ` · ${activeCount} online` : ''}`;
  } else if (online) {
    subtitle = 'Online';
  } else {
    subtitle = formatLastSeen(lastSeen);
  }

  const toggleMute = useCallback(async () => {
    await updateConversationSettings(conversation._id, { muted: !conversation.mySettings.muted });
    setMenuOpen(false);
  }, [conversation._id, conversation.mySettings.muted, updateConversationSettings]);

  const togglePin = useCallback(async () => {
    await updateConversationSettings(conversation._id, { pinned: !conversation.mySettings.pinned });
    setMenuOpen(false);
  }, [conversation._id, conversation.mySettings.pinned, updateConversationSettings]);

  const toggleArchive = useCallback(async () => {
    await updateConversationSettings(conversation._id, { archived: !conversation.mySettings.archived });
    setMenuOpen(false);
  }, [conversation._id, conversation.mySettings.archived, updateConversationSettings]);

  return (
    <header className="flex items-center gap-2 border-b border-slate-200 bg-white/90 px-3 py-2.5 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90 sm:px-4">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to chats"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
      )}

      <button
        type="button"
        onClick={onOpenInfo}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-1 py-1 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
        aria-label="Open conversation details"
      >
        <Avatar
          user={conversation.isGroup ? { fullName: conversation.groupName, username: conversation.groupName, profilePicture: conversation.groupImage } : other}
          size="sm"
          online={online}
          showStatus={!conversation.isGroup}
        />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 truncate text-sm font-bold text-slate-900 dark:text-white">
            {conversation.isGroup ? conversation.groupName || 'Group chat' : other?.fullName || 'Unknown user'}
            {conversation.mySettings.pinned && <Pin className="h-3 w-3 shrink-0 text-indigo-500" aria-label="Pinned" />}
            {conversation.mySettings.muted && <BellOff className="h-3 w-3 shrink-0 text-slate-400" aria-label="Muted" />}
          </p>
          <p className={cn('truncate text-xs', online && !conversation.isGroup ? 'font-medium text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400')}>
            {subtitle}
          </p>
        </div>
      </button>

      {onSearch && (
        <button
          type="button"
          onClick={onSearch}
          aria-label="Search messages in conversation"
          className="icon-btn hidden sm:inline-flex"
        >
          <Search className="h-5 w-5" />
        </button>
      )}

      <div className="relative" ref={menuRef}>
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-label="Conversation options"
          aria-expanded={menuOpen}
          className="icon-btn"
        >
          <MoreVertical className="h-5 w-5" />
        </button>
        {menuOpen && (
          <div className="absolute right-0 top-11 z-30 w-52 animate-scale-in overflow-hidden rounded-xl border border-slate-200 bg-white py-1 text-sm text-slate-700 shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
            <button type="button" onClick={() => { setMenuOpen(false); onOpenInfo(); }} className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800">
              <Info className="h-4 w-4" /> Conversation info
            </button>
            {onSearch && (
              <button type="button" onClick={() => { setMenuOpen(false); onSearch(); }} className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 sm:hidden">
                <Search className="h-4 w-4" /> Search in chat
              </button>
            )}
            <button type="button" onClick={() => void togglePin()} className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800">
              <Pin className="h-4 w-4" /> {conversation.mySettings.pinned ? 'Unpin chat' : 'Pin chat'}
            </button>
            <button type="button" onClick={() => void toggleMute()} className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800">
              {conversation.mySettings.muted ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
              {conversation.mySettings.muted ? 'Unmute notifications' : 'Mute notifications'}
            </button>
            <button type="button" onClick={() => void toggleArchive()} className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800">
              {conversation.mySettings.archived ? <Users className="h-4 w-4" /> : <X className="h-4 w-4" />}
              {conversation.mySettings.archived ? 'Unarchive chat' : 'Archive chat'}
            </button>
          </div>
        )}
      </div>
    </header>
  );
}

/** Small shared helper used by profile-ish UIs to show typed user details. */
export function UserLine({ user }: { user: UserSummary }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <Avatar user={user} size="xs" />
      <span className="truncate text-sm font-medium">{user.fullName}</span>
    </span>
  );
}
