import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { MessageSquareOff, Search, X } from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import { cn, formatRelative, formatTime } from '../lib/utils';
import type { Conversation, Message } from '../types';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';
import { Button, ConfirmDialog, EmptyState, PageLoader } from '../components/ui';
import { ChatHeader } from '../components/chat/ChatHeader';
import { InfoPanel } from '../components/chat/InfoPanel';
import { ForwardModal } from '../components/chat/ForwardModal';
import { MessageInput } from '../components/chat/MessageInput';
import { MessageList } from '../components/chat/MessageList';

export default function ConversationPage() {
  const { conversationId = '' } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();
  const { presence, connected } = useSocket();
  const {
    getConversation,
    ensureConversation,
    upsertConversation,
    loadInitialMessages,
    loadOlderMessages,
    messagesByConv,
    hasMoreByConv,
    loadingMessages,
    loadingOlder,
    typingByConv,
    sendMessage,
    editMessage,
    deleteMessage,
    toggleReaction,
    markRead,
    emitTyping,
    setActiveConversationId,
  } = useChat();

  const myId = user?._id || '';
  const [loadingConv, setLoadingConv] = useState(true);
  const conversation = getConversation(conversationId);

  const [replyTarget, setReplyTarget] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Message | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [forwardTarget, setForwardTarget] = useState<Message | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  // In-conversation search
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Message[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchSeq = useRef(0);
  const highlightTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load / validate the conversation whenever the route param changes.
  useEffect(() => {
    let active = true;
    setLoadingConv(true);
    setReplyTarget(null);
    setEditing(null);
    setInfoOpen(false);
    setSearchOpen(false);
    setSearchQuery('');
    setSearchResults([]);
    setHighlightedId(null);
    (async () => {
      const conv = await ensureConversation(conversationId);
      if (!active) return;
      setLoadingConv(false);
      if (conv) {
        void loadInitialMessages(conversationId);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  // Mark this conversation as active so incoming messages are auto-read.
  useEffect(() => {
    setActiveConversationId(conversationId);
    markRead(conversationId);
    return () => {
      setActiveConversationId(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, connected]);

  const messages = messagesByConv[conversationId] || [];

  // Clear unread badge once the history is loaded / new messages arrive.
  useEffect(() => {
    if (conversation && messages.length > 0) markRead(conversationId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length, conversationId]);

  // Mark as read when the tab regains focus.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') markRead(conversationId);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [conversationId, markRead]);

  useEffect(
    () => () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
      if (highlightTimer.current) clearTimeout(highlightTimer.current);
    },
    []
  );

  const jumpToMessage = useCallback((messageId: string) => {
    setHighlightedId(messageId);
    if (highlightTimer.current) clearTimeout(highlightTimer.current);
    highlightTimer.current = setTimeout(() => setHighlightedId(null), 2400);
  }, []);

  // Debounced message search
  useEffect(() => {
    if (!searchOpen) return;
    if (searchTimer.current) clearTimeout(searchTimer.current);
    const q = searchQuery.trim();
    const seq = ++searchSeq.current;
    if (!q) {
      setSearchResults([]);
      setSearching(false);
      setSearchError('');
      return;
    }
    setSearching(true);
    setSearchError('');
    searchTimer.current = setTimeout(async () => {
      try {
        const { data } = await api.get('/messages/search', { params: { q, conversationId, limit: 25 } });
        if (seq !== searchSeq.current) return;
        setSearchResults(data.messages || []);
      } catch (err) {
        if (seq !== searchSeq.current) return;
        setSearchResults([]);
        setSearchError(getErrorMessage(err, 'Search failed'));
      } finally {
        if (seq === searchSeq.current) setSearching(false);
      }
    }, 320);
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
  }, [searchQuery, searchOpen, conversationId]);

  const closeSearch = () => {
    setSearchOpen(false);
    setSearchQuery('');
    setSearchResults([]);
    setSearchError('');
  };

  const handleSend = async (input: {
    content: string;
    messageType: 'text' | 'image' | 'video' | 'audio' | 'file';
    attachment?: Parameters<typeof sendMessage>[1]['attachment'];
    replyTo?: string | null;
  }): Promise<boolean> => {
    if (editing) {
      return editMessage(editing._id, input.content);
    }
    return sendMessage(conversationId, input);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const ok = await deleteMessage(deleteTarget._id);
    setDeleting(false);
    if (ok) {
      toast('Message deleted', 'success');
      setDeleteTarget(null);
      if (editing?._id === deleteTarget._id) setEditing(null);
      if (replyTarget?._id === deleteTarget._id) setReplyTarget(null);
    }
  };

  const startReply = (message: Message) => {
    setEditing(null);
    setReplyTarget(message);
  };

  const startEdit = (message: Message) => {
    setReplyTarget(null);
    setEditing(message);
  };

  const handleReact = (message: Message, emoji: string) => {
    void toggleReaction(message._id, emoji);
  };

  const handleTyping = useCallback(
    (isTyping: boolean) => {
      emitTyping(conversationId, isTyping);
    },
    [conversationId, emitTyping]
  );

  if (loadingConv && !conversation) {
    return <PageLoader label="Opening conversation…" />;
  }

  if (!conversation) {
    return (
      <div className="flex h-full items-center justify-center">
        <EmptyState
          icon={MessageSquareOff}
          title="Conversation not found"
          description="This chat may have been removed, or you may no longer be a member of it."
          action={
            <Button onClick={() => navigate('/app')} leftIcon={<MessageSquareOff className="h-4 w-4" />}>
              Back to chats
            </Button>
          }
        />
      </div>
    );
  }

  const isGroup = conversation.isGroup;
  const otherId = conversation.otherUser?._id;
  const otherPresence = otherId ? presence[otherId] : undefined;
  const blocked = !isGroup && (conversation.blocked || conversation.blockedByOther);
  const disabledReason = conversation.blocked
    ? 'You blocked this user. Unblock them from the details panel to continue chatting.'
    : conversation.blockedByOther
      ? 'You can no longer message this user.'
      : undefined;

  // Keep the presence-aware status visible in the header for DMs.
  const effectiveConversation: Conversation = {
    ...conversation,
    isOnline: otherPresence?.online ?? conversation.isOnline,
    otherUser: conversation.otherUser && otherPresence
      ? { ...conversation.otherUser, status: otherPresence.online ? 'online' : 'offline', lastSeen: otherPresence.online ? conversation.otherUser.lastSeen : otherPresence.lastSeen ?? conversation.otherUser.lastSeen }
      : conversation.otherUser,
  };
  void upsertConversation;

  const jumpFromSearch = (message: Message) => {
    jumpToMessage(message._id);
    closeSearch();
  };

  return (
    <div className="flex h-full min-h-0 flex-1 bg-slate-50 dark:bg-slate-950">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <ChatHeader
          conversation={effectiveConversation}
          presence={otherPresence}
          onOpenInfo={() => setInfoOpen((v) => !v)}
          onBack={() => navigate('/app')}
          onSearch={() => (searchOpen ? closeSearch() : setSearchOpen(true))}
        />

        {searchOpen && (
          <div className="border-b border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900 sm:px-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search messages in this conversation…"
                aria-label="Search messages in this conversation"
                className="field-input h-10 rounded-xl pl-10 pr-10"
              />
              <button
                type="button"
                onClick={closeSearch}
                aria-label="Close message search"
                className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {searchQuery.trim() && (
              <div className="mt-2 max-h-56 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700">
                {searching ? (
                  <p className="px-3 py-4 text-center text-sm text-slate-500 dark:text-slate-400">Searching…</p>
                ) : searchError ? (
                  <p className="px-3 py-4 text-center text-sm text-rose-600 dark:text-rose-400">{searchError}</p>
                ) : searchResults.length === 0 ? (
                  <p className="px-3 py-4 text-center text-sm text-slate-500 dark:text-slate-400">No messages found for “{searchQuery.trim()}”.</p>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {searchResults.map((m) => (
                      <li key={m._id}>
                        <button
                          type="button"
                          onClick={() => jumpFromSearch(m)}
                          className="flex w-full items-start gap-3 px-3 py-2.5 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="flex items-baseline justify-between gap-2">
                              <span className="truncate text-xs font-semibold text-indigo-600 dark:text-indigo-300">
                                {m.senderId?.fullName || 'Unknown user'}
                              </span>
                              <span className="shrink-0 text-[11px] text-slate-400">{formatRelative(m.createdAt)}</span>
                            </span>
                            <span className="mt-0.5 line-clamp-2 block break-words text-sm text-slate-700 dark:text-slate-200">{m.content}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}

        {blocked && (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs font-medium text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            {conversation.blocked ? 'You blocked this user.' : 'You can no longer message this user.'} Open chat details to manage this conversation.
          </div>
        )}

        {editing && editing.attachment && (
          <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            Attachments cannot be changed while editing — your caption will be updated.
          </div>
        )}

        <MessageList
          conversation={effectiveConversation}
          messages={messages}
          loading={Boolean(loadingMessages[conversationId])}
          hasMore={Boolean(hasMoreByConv[conversationId])}
          loadingOlder={Boolean(loadingOlder[conversationId])}
          typingUsers={typingByConv[conversationId] || []}
          currentUserId={myId}
          highlightedId={highlightedId}
          onLoadOlder={() => void loadOlderMessages(conversationId)}
          onReply={startReply}
          onEdit={startEdit}
          onDelete={(message) => setDeleteTarget(message)}
          onForward={(message) => setForwardTarget(message)}
          onReact={handleReact}
          onJumpTo={jumpToMessage}
        />

        <MessageInput
          conversationId={conversationId}
          replyTarget={replyTarget}
          editing={editing}
          onCancelReply={() => setReplyTarget(null)}
          onCancelEdit={() => setEditing(null)}
          onSend={handleSend}
          onTyping={handleTyping}
          disabled={blocked}
          disabledReason={disabledReason}
        />
      </div>

      {/* Desktop details panel */}
      {infoOpen && (
        <div className="hidden lg:flex">
          <InfoPanel open={infoOpen} conversation={effectiveConversation} onClose={() => setInfoOpen(false)} />
        </div>
      )}

      {/* Mobile details overlay */}
      {infoOpen && (
        <div className={cn('fixed inset-0 z-50 bg-white dark:bg-slate-900 lg:hidden')}>
          <InfoPanel open={infoOpen} conversation={effectiveConversation} onClose={() => setInfoOpen(false)} />
        </div>
      )}

      <ForwardModal open={Boolean(forwardTarget)} message={forwardTarget} onClose={() => setForwardTarget(null)} />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete message?"
        description="This message will be removed for everyone in the conversation. This action cannot be undone."
        confirmLabel="Delete message"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </div>
  );
}
