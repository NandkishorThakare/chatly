import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Archive,
  MessageSquareText,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react';
import { api, getErrorMessage } from '../../lib/api';
import { cn, conversationPreview, formatListTime } from '../../lib/utils';
import type { UserSummary } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { useSocket } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import { Avatar, Button, EmptyState, Skeleton } from '../ui';
import { CreateGroupModal } from './CreateGroupModal';

type Tab = 'chats' | 'groups' | 'archived';

export function ConversationList({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useAuth();
  const { conversations, loadingConversations, upsertConversation, unreadTotal } = useChat();
  const { presence } = useSocket();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState<Tab>('chats');
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState<UserSummary[]>([]);
  const [searchingPeople, setSearchingPeople] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [creatingWith, setCreatingWith] = useState<string | null>(null);
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestSeq = useRef(0);
  const myId = user?._id || '';

  useEffect(() => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    const q = query.trim();
    requestSeq.current += 1;
    const seq = requestSeq.current;
    if (q.length < 2) {
      setPeople([]);
      setSearchingPeople(false);
      setSearchError('');
      return;
    }
    setSearchingPeople(true);
    setSearchError('');
    searchTimer.current = setTimeout(async () => {
      try {
        const { data } = await api.get('/users/search', { params: { q, limit: 15 } });
        if (seq === requestSeq.current) setPeople(data.users || []);
      } catch (err) {
        if (seq === requestSeq.current) {
          setPeople([]);
          setSearchError(getErrorMessage(err, 'Could not search for people'));
        }
      } finally {
        if (seq === requestSeq.current) setSearchingPeople(false);
      }
    }, 320);
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
  }, [query]);

  const openConversation = (id: string) => {
    navigate(`/app/c/${id}`);
    onNavigate?.();
  };

  const startChat = async (person: UserSummary) => {
    setCreatingWith(person._id);
    try {
      const { data } = await api.post('/conversations', { isGroup: false, userId: person._id });
      if (data?.conversation) {
        upsertConversation(data.conversation);
        setQuery('');
        openConversation(data.conversation._id);
      }
    } catch (err) {
      toast(getErrorMessage(err, 'Could not start a conversation'), 'error');
    } finally {
      setCreatingWith(null);
    }
  };

  const archivedCount = useMemo(() => conversations.filter((c) => c.mySettings.archived).length, [conversations]);
  const archivedUnread = useMemo(
    () => conversations.filter((c) => c.mySettings.archived).reduce((sum, c) => sum + (c.unreadCount || 0), 0),
    [conversations]
  );
  const activeUnread = unreadTotal - archivedUnread;

  const filteredConversations = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = conversations.filter((c) => {
      if (tab === 'archived') return c.mySettings.archived;
      if (tab === 'groups') return !c.mySettings.archived && c.isGroup;
      return !c.mySettings.archived && !c.isGroup;
    });
    const matched = q.length < 2
      ? list
      : list.filter((c) => {
          const name = c.isGroup ? c.groupName : c.otherUser?.fullName || c.otherUser?.username || '';
          return name.toLowerCase().includes(q) || (c.isGroup && c.groupDescription?.toLowerCase().includes(q));
        });
    return [...matched].sort((a, b) => {
      if (a.mySettings.pinned !== b.mySettings.pinned) return a.mySettings.pinned ? -1 : 1;
      return new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime();
    });
  }, [conversations, tab, query]);

  const showPeople = query.trim().length >= 2;

  const tabs: { key: Tab; label: string; count?: number }[] = [
    { key: 'chats', label: 'Chats', count: activeUnread > 0 ? activeUnread : undefined },
    { key: 'groups', label: 'Groups' },
    { key: 'archived', label: 'Archived', count: archivedUnread > 0 ? archivedUnread : undefined },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Mobile brand row */}
      <div className="flex items-center justify-between px-4 pb-2 pt-3 lg:hidden">
        <div className="flex items-center gap-2">
          <span className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">Chatly</span>
          <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
        </div>
        {unreadTotal > 0 && (
          <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-xs font-bold text-white">{unreadTotal} unread</span>
        )}
      </div>

      {/* Search + new group */}
      <div className="space-y-2.5 px-3 pb-2 pt-2 lg:px-4 lg:pt-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chats or people…"
            aria-label="Search chats or people"
            className="field-input h-11 rounded-xl pl-10 pr-10"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80" role="tablist" aria-label="Conversation filters">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => setTab(t.key)}
                className={cn(
                  'inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition',
                  tab === t.key
                    ? 'bg-white text-indigo-600 shadow-sm dark:bg-slate-900 dark:text-indigo-300'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                )}
              >
                {t.label}
                {t.count ? (
                  <span className="rounded-full bg-indigo-600 px-1.5 text-[10px] font-bold leading-4 text-white">{t.count}</span>
                ) : null}
              </button>
            ))}
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setGroupModalOpen(true)}
            leftIcon={<Plus className="h-4 w-4" />}
            className="shrink-0 px-2.5"
            aria-label="New group"
          >
            <span className="hidden sm:inline lg:inline">New group</span>
          </Button>
        </div>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto px-2 pb-4 scrollbar-thin lg:px-3">
        {showPeople && (
          <div className="mb-3">
            <p className="px-2 pb-1.5 pt-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">People</p>
            {searchingPeople ? (
              <div className="space-y-1 px-1">
                {[0, 1].map((i) => (
                  <div key={i} className="flex items-center gap-3 px-2 py-2">
                    <Skeleton className="h-10 w-10 rounded-full" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-3.5 w-32" />
                      <Skeleton className="h-3 w-20" />
                    </div>
                  </div>
                ))}
              </div>
            ) : searchError ? (
              <p className="px-2 py-3 text-sm text-rose-600 dark:text-rose-400">{searchError}</p>
            ) : people.length === 0 ? (
              <p className="px-2 py-3 text-sm text-slate-500 dark:text-slate-400">No people found for “{query.trim()}”.</p>
            ) : (
              <ul className="space-y-0.5">
                {people.map((p) => {
                  const online = presence[p._id]?.online ?? p.status === 'online';
                  return (
                    <li key={p._id}>
                      <button
                        type="button"
                        onClick={() => void startChat(p)}
                        disabled={creatingWith === p._id}
                        className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-slate-100 disabled:opacity-60 dark:hover:bg-slate-800/70"
                      >
                        <Avatar user={p} size="md" online={online} showStatus />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{p.fullName}</span>
                          <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                            {creatingWith === p._id ? 'Starting chat…' : `@${p.username}`}
                          </span>
                        </span>
                        <span className="shrink-0 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
                          Message
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="mx-2 my-3 border-t border-slate-200 dark:border-slate-800" />
          </div>
        )}

        {loadingConversations && conversations.length === 0 ? (
          <div className="space-y-1 px-1 pt-1">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center gap-3 px-2 py-2.5">
                <Skeleton className="h-12 w-12 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-32" />
                  <Skeleton className="h-3 w-48" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredConversations.length === 0 ? (
          showPeople ? null : (
            <EmptyState
              icon={tab === 'groups' ? Users : tab === 'archived' ? Archive : MessageSquareText}
              title={tab === 'groups' ? 'No groups yet' : tab === 'archived' ? 'No archived chats' : 'No conversations yet'}
              description={
                tab === 'groups'
                  ? 'Create a group to chat with several people at once.'
                  : tab === 'archived'
                    ? 'Chats you archive will appear here. Open a chat menu to archive it.'
                    : 'Search for people above to start your first chat.'
              }
              action={
                tab === 'groups' ? (
                  <Button size="sm" onClick={() => setGroupModalOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>
                    New group
                  </Button>
                ) : tab === 'chats' && !showPeople ? (
                  <p className="text-xs text-slate-400">Tip: type at least 2 characters in the search box.</p>
                ) : undefined
              }
              className="py-10"
            />
          )
        ) : (
          <ul className="space-y-0.5">
            {filteredConversations.map((conv) => {
              const label = conv.isGroup ? conv.groupName || 'Group chat' : conv.otherUser?.fullName || 'Unknown user';
              const online = conv.isGroup
                ? false
                : (conv.otherUser && (presence[conv.otherUser._id]?.online ?? conv.otherUser.status === 'online')) || false;
              const preview = conversationPreview(conv, myId);
              const unread = conv.unreadCount || 0;
              return (
                <li key={conv._id}>
                  <button
                    type="button"
                    onClick={() => openConversation(conv._id)}
                    className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition hover:bg-slate-100 dark:hover:bg-slate-800/70"
                  >
                    <Avatar
                      user={
                        conv.isGroup
                          ? { fullName: conv.groupName, username: conv.groupName, profilePicture: conv.groupImage }
                          : conv.otherUser
                      }
                      size="md"
                      online={online}
                      showStatus={!conv.isGroup}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="min-w-0 flex-1 truncate text-sm font-bold text-slate-900 dark:text-slate-100">{label}</span>
                        {conv.lastMessage && (
                          <span className={cn('shrink-0 text-[11px]', unread > 0 ? 'font-semibold text-indigo-600 dark:text-indigo-300' : 'text-slate-400')}>
                            {formatListTime(conv.lastMessage.createdAt)}
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 flex items-center gap-1.5">
                        <span className={cn('min-w-0 flex-1 truncate text-xs', unread > 0 ? 'font-semibold text-slate-700 dark:text-slate-200' : 'text-slate-500 dark:text-slate-400')}>
                          {preview}
                        </span>
                        {conv.mySettings.muted && <span className="shrink-0 text-[10px] text-slate-400" title="Muted">🔕</span>}
                        {unread > 0 && (
                          <span className="inline-flex min-w-[1.25rem] shrink-0 items-center justify-center rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                            {unread > 99 ? '99+' : unread}
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <CreateGroupModal
        open={groupModalOpen}
        onClose={() => setGroupModalOpen(false)}
        onCreated={(conv) => {
          setTab('groups');
          openConversation(conv._id);
        }}
      />
    </div>
  );
}
