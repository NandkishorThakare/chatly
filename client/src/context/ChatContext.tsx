import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { api, getErrorMessage } from '../lib/api';
import { playBeep } from '../lib/utils';
import type { AppNotification, Conversation, LastMessage, Message, UploadedFile } from '../types';
import { useAuth } from './AuthContext';
import { useSocket } from './SocketContext';
import { useToast } from './ToastContext';

export interface SendMessageInput {
  content?: string;
  messageType?: 'text' | 'image' | 'video' | 'audio' | 'file';
  attachment?: UploadedFile | null;
  attachmentUrl?: string;
  replyTo?: string | null;
}

export interface TypingUser {
  userId: string;
  fullName: string;
  username: string;
}

interface ChatContextValue {
  conversations: Conversation[];
  loadingConversations: boolean;
  refreshConversations: () => Promise<void>;
  getConversation: (id: string) => Conversation | undefined;
  ensureConversation: (id: string) => Promise<Conversation | null>;
  upsertConversation: (conv: Conversation) => void;
  removeConversationLocal: (id: string) => void;
  updateConversationSettings: (id: string, patch: { muted?: boolean; archived?: boolean; pinned?: boolean }) => Promise<Conversation | null>;
  unreadTotal: number;

  notifications: AppNotification[];
  unreadNotifications: number;
  refreshNotifications: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;

  messagesByConv: Record<string, Message[]>;
  hasMoreByConv: Record<string, boolean>;
  loadingMessages: Record<string, boolean>;
  loadingOlder: Record<string, boolean>;
  loadInitialMessages: (convId: string, force?: boolean) => Promise<void>;
  loadOlderMessages: (convId: string) => Promise<void>;
  sendMessage: (convId: string, input: SendMessageInput) => Promise<boolean>;
  editMessage: (messageId: string, content: string) => Promise<boolean>;
  deleteMessage: (messageId: string) => Promise<boolean>;
  toggleReaction: (messageId: string, emoji: string) => Promise<void>;
  forwardMessage: (messageId: string, conversationIds: string[]) => Promise<boolean>;

  typingByConv: Record<string, TypingUser[]>;
  emitTyping: (convId: string, isTyping: boolean) => void;
  markRead: (convId: string) => void;

  activeConversationId: string | null;
  setActiveConversationId: (id: string | null) => void;
}

const ChatContext = createContext<ChatContextValue | null>(null);

function lastMessageFrom(msg: Message): LastMessage {
  return {
    _id: msg._id,
    senderId: msg.senderId?._id || null,
    senderName: msg.senderId?.fullName || '',
    messageType: msg.messageType,
    content: msg.content || '',
    attachmentName: msg.attachment?.name || '',
    deleted: Boolean(msg.deletedAt),
    createdAt: msg.createdAt,
  };
}

function sortMessages(list: Message[]): Message[] {
  return [...list].sort((a, b) => {
    const diff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    if (diff !== 0) return diff;
    return a._id.localeCompare(b._id);
  });
}

function mergeMessages(base: Message[], incoming: Message[]): Message[] {
  const byId = new Map<string, Message>();
  for (const m of base) byId.set(m._id, m);
  const byClient = new Map<string, string>();
  for (const m of incoming) {
    if (m.clientId) {
      const existingId = [...byId.values()].find((x) => x.clientId === m.clientId)?._id;
      if (existingId && existingId !== m._id) byId.delete(existingId);
      byClient.set(m.clientId, m._id);
    }
    byId.set(m._id, m);
  }
  void byClient;
  return sortMessages([...byId.values()]);
}

export function ChatProvider({ children }: { children: ReactNode }) {
  const { user, token } = useAuth();
  const { socket, connected } = useSocket();
  const { toast } = useToast();

  const myId = user?._id || '';

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [messagesByConv, setMessagesByConv] = useState<Record<string, Message[]>>({});
  const [hasMoreByConv, setHasMoreByConv] = useState<Record<string, boolean>>({});
  const [cursorsByConv, setCursorsByConv] = useState<Record<string, string | null>>({});
  const [loadingMessages, setLoadingMessages] = useState<Record<string, boolean>>({});
  const [loadingOlder, setLoadingOlder] = useState<Record<string, boolean>>({});
  const [typingByConv, setTypingByConv] = useState<Record<string, TypingUser[]>>({});
  const [activeConversationId, setActiveConversationIdState] = useState<string | null>(null);

  const socketRef = useRef(socket);
  const userRef = useRef(user);
  const myIdRef = useRef(myId);
  const activeIdRef = useRef<string | null>(null);
  const conversationsRef = useRef<Conversation[]>([]);
  const messagesRef = useRef<Record<string, Message[]>>({});
  const cursorsRef = useRef<Record<string, string | null>>({});
  const loadingRef = useRef<Record<string, boolean>>({});
  const loadingOlderRef = useRef<Record<string, boolean>>({});
  const pendingRef = useRef<Record<string, Message[]>>({});
  const typingTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  useEffect(() => {
    socketRef.current = socket;
  }, [socket]);
  useEffect(() => {
    userRef.current = user;
    myIdRef.current = user?._id || '';
  }, [user]);
  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);
  useEffect(() => {
    messagesRef.current = messagesByConv;
  }, [messagesByConv]);
  useEffect(() => {
    cursorsRef.current = cursorsByConv;
  }, [cursorsByConv]);

  const setActiveConversationId = useCallback((id: string | null) => {
    activeIdRef.current = id;
    setActiveConversationIdState(id);
  }, []);

  const refreshConversations = useCallback(async () => {
    setLoadingConversations(true);
    try {
      const { data } = await api.get('/conversations');
      setConversations(data.conversations || []);
    } catch {
      /* the API interceptor handles expired sessions */
    } finally {
      setLoadingConversations(false);
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    try {
      const { data } = await api.get('/notifications', { params: { limit: 50 } });
      setNotifications(data.notifications || []);
    } catch {
      /* ignore */
    }
  }, []);

  const upsertConversation = useCallback((conv: Conversation) => {
    if (!conv?._id) return;
    setConversations((prev) => {
      const idx = prev.findIndex((c) => c._id === conv._id);
      if (idx === -1) return [conv, ...prev];
      const next = [...prev];
      next[idx] = conv;
      return next;
    });
  }, []);

  const removeConversationLocal = useCallback((id: string) => {
    setConversations((prev) => prev.filter((c) => c._id !== id));
    setMessagesByConv((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);

  const ensureConversation = useCallback(
    async (id: string): Promise<Conversation | null> => {
      const existing = conversationsRef.current.find((c) => c._id === id);
      if (existing) return existing;
      try {
        const { data } = await api.get(`/conversations/${id}`);
        if (data?.conversation) {
          upsertConversation(data.conversation);
          return data.conversation as Conversation;
        }
        return null;
      } catch {
        return null;
      }
    },
    [upsertConversation]
  );

  const markRead = useCallback((convId: string) => {
    setConversations((prev) =>
      prev.map((c) => (c._id === convId && c.unreadCount !== 0 ? { ...c, unreadCount: 0 } : c))
    );
    const s = socketRef.current;
    if (s?.connected) s.emit('message:read', { conversationId: convId }, () => {});
  }, []);

  const emitTyping = useCallback((convId: string, isTyping: boolean) => {
    const s = socketRef.current;
    if (s?.connected) s.emit('typing', { conversationId: convId, isTyping });
  }, []);

  const applyMessageUpdate = useCallback((msg: Message) => {
    if (!msg?._id || !msg.conversationId) return;
    const convId = msg.conversationId;
    setMessagesByConv((prev) => {
      const list = prev[convId];
      if (!list) return prev;
      if (!list.some((m) => m._id === msg._id)) return prev;
      return { ...prev, [convId]: list.map((m) => (m._id === msg._id ? msg : m)) };
    });
    setConversations((prev) =>
      prev.map((c) => {
        if (c._id !== convId || !c.lastMessage || c.lastMessage._id !== msg._id) return c;
        return {
          ...c,
          lastMessage: {
            ...c.lastMessage,
            content: msg.deletedAt ? '' : msg.content || '',
            attachmentName: msg.deletedAt ? '' : msg.attachment?.name || '',
            deleted: Boolean(msg.deletedAt),
          },
        };
      })
    );
  }, []);

  const applyNewMessage = useCallback(
    (msg: Message, options: { incrementUnread?: boolean } = {}) => {
      if (!msg?._id || !msg.conversationId) return;
      const convId = msg.conversationId;

      setMessagesByConv((prev) => {
        const list = prev[convId];
        if (!list) {
          pendingRef.current[convId] = mergeMessages(pendingRef.current[convId] || [], [msg]);
          return prev;
        }
        return { ...prev, [convId]: mergeMessages(list, [msg]) };
      });

      const mine = msg.senderId?._id === myIdRef.current;
      const isActive = activeIdRef.current === convId;
      setConversations((prev) =>
        prev.map((c) => {
          if (c._id !== convId) return c;
          const nextUnread = mine || isActive ? 0 : (c.unreadCount || 0) + (options.incrementUnread ? 1 : 0);
          return {
            ...c,
            lastMessage: lastMessageFrom(msg),
            updatedAt: msg.createdAt,
            unreadCount: nextUnread,
          };
        })
      );

      if (!mine && isActive) {
        const s = socketRef.current;
        if (s?.connected) s.emit('message:read', { conversationId: convId }, () => {});
      }
    },
    []
  );

  const loadInitialMessages = useCallback(async (convId: string, force = false) => {
    if (loadingRef.current[convId]) return;
    if (!force && messagesRef.current[convId]) return;
    loadingRef.current[convId] = true;
    setLoadingMessages((prev) => ({ ...prev, [convId]: true }));
    try {
      const { data } = await api.get(`/conversations/${convId}/messages`, { params: { limit: 30 } });
      const fetched: Message[] = data.messages || [];
      const pending = pendingRef.current[convId] || [];
      delete pendingRef.current[convId];
      const merged = mergeMessages(fetched, pending);
      setMessagesByConv((prev) => ({ ...prev, [convId]: merged }));
      setHasMoreByConv((prev) => ({ ...prev, [convId]: Boolean(data.hasMore) }));
      setCursorsByConv((prev) => ({ ...prev, [convId]: data.nextCursor || null }));
    } catch (err) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 404) {
        removeConversationLocal(convId);
      } else {
        toast(getErrorMessage(err, 'Could not load messages'), 'error');
      }
    } finally {
      loadingRef.current[convId] = false;
      setLoadingMessages((prev) => ({ ...prev, [convId]: false }));
    }
  }, [removeConversationLocal, toast]);

  const loadOlderMessages = useCallback(async (convId: string) => {
    const cursor = cursorsRef.current[convId];
    if (!cursor || loadingOlderRef.current[convId]) return;
    loadingOlderRef.current[convId] = true;
    setLoadingOlder((prev) => ({ ...prev, [convId]: true }));
    try {
      const { data } = await api.get(`/conversations/${convId}/messages`, { params: { limit: 30, before: cursor } });
      const older: Message[] = data.messages || [];
      setMessagesByConv((prev) => ({ ...prev, [convId]: mergeMessages(older, prev[convId] || []) }));
      setHasMoreByConv((prev) => ({ ...prev, [convId]: Boolean(data.hasMore) }));
      setCursorsByConv((prev) => ({ ...prev, [convId]: data.nextCursor || null }));
    } catch (err) {
      toast(getErrorMessage(err, 'Could not load older messages'), 'error');
    } finally {
      loadingOlderRef.current[convId] = false;
      setLoadingOlder((prev) => ({ ...prev, [convId]: false }));
    }
  }, [toast]);

  const sendMessage = useCallback(
    async (convId: string, input: SendMessageInput): Promise<boolean> => {
      const clientId = `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      const payload: Record<string, unknown> = {
        conversationId: convId,
        content: (input.content || '').trim(),
        messageType: input.messageType || 'text',
        clientId,
      };
      if (input.attachment) {
        payload.attachment = {
          url: input.attachment.url,
          publicId: input.attachment.publicId || '',
          name: input.attachment.name,
          size: input.attachment.size,
          mimeType: input.attachment.mimeType,
        };
      } else if (input.attachmentUrl) {
        payload.attachmentUrl = input.attachmentUrl;
      }
      if (input.replyTo) payload.replyTo = input.replyTo;

      const s = socketRef.current;
      if (s?.connected) {
        const ack = await new Promise<{ ok?: boolean; message?: Message; error?: string; timedOut?: boolean }>((resolve) => {
          let settled = false;
          const timer = setTimeout(() => {
            if (settled) return;
            settled = true;
            resolve({ ok: false, timedOut: true });
          }, 8000);
          try {
            s.emit('message:send', payload, (response: { ok?: boolean; message?: Message; error?: string }) => {
              if (settled) return;
              settled = true;
              clearTimeout(timer);
              resolve(response || { ok: false, error: 'No response from server' });
            });
          } catch {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              resolve({ ok: false, timedOut: true });
            }
          }
        });
        if (ack.ok && ack.message) {
          applyNewMessage(ack.message);
          return true;
        }
        if (!ack.timedOut) {
          toast(ack.error || 'Could not send message', 'error');
          return false;
        }
        // On timeout fall back to REST; the clientId makes the retry idempotent.
      }

      try {
        const { data } = await api.post(`/conversations/${convId}/messages`, payload);
        if (data?.message) applyNewMessage(data.message);
        return true;
      } catch (err) {
        toast(getErrorMessage(err, 'Could not send message'), 'error');
        return false;
      }
    },
    [applyNewMessage, toast]
  );

  const editMessage = useCallback(
    async (messageId: string, content: string): Promise<boolean> => {
      try {
        const { data } = await api.patch(`/messages/${messageId}`, { content });
        if (data?.message) applyMessageUpdate(data.message);
        return true;
      } catch (err) {
        toast(getErrorMessage(err, 'Could not edit message'), 'error');
        return false;
      }
    },
    [applyMessageUpdate, toast]
  );

  const deleteMessage = useCallback(
    async (messageId: string): Promise<boolean> => {
      try {
        const { data } = await api.delete(`/messages/${messageId}`);
        if (data?.message) applyMessageUpdate(data.message);
        return true;
      } catch (err) {
        toast(getErrorMessage(err, 'Could not delete message'), 'error');
        return false;
      }
    },
    [applyMessageUpdate, toast]
  );

  const toggleReaction = useCallback(
    async (messageId: string, emoji: string) => {
      try {
        const { data } = await api.post(`/messages/${messageId}/reactions`, { emoji });
        if (data?.message) applyMessageUpdate(data.message);
      } catch (err) {
        toast(getErrorMessage(err, 'Could not update reaction'), 'error');
      }
    },
    [applyMessageUpdate, toast]
  );

  const forwardMessage = useCallback(
    async (messageId: string, conversationIds: string[]): Promise<boolean> => {
      try {
        const { data } = await api.post(`/messages/${messageId}/forward`, { conversationIds });
        const forwarded: Message[] = data?.messages || [];
        for (const msg of forwarded) applyNewMessage(msg);
        return forwarded.length > 0;
      } catch (err) {
        toast(getErrorMessage(err, 'Could not forward message'), 'error');
        return false;
      }
    },
    [applyNewMessage, toast]
  );

  const updateConversationSettings = useCallback(
    async (id: string, patch: { muted?: boolean; archived?: boolean; pinned?: boolean }): Promise<Conversation | null> => {
      try {
        const { data } = await api.patch(`/conversations/${id}/settings`, patch);
        if (data?.conversation) {
          upsertConversation(data.conversation);
          return data.conversation as Conversation;
        }
        return null;
      } catch (err) {
        toast(getErrorMessage(err, 'Could not update chat settings'), 'error');
        return null;
      }
    },
    [toast, upsertConversation]
  );

  const markNotificationRead = useCallback(async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, isRead: true } : n)));
    try {
      await api.patch(`/notifications/${id}/read`);
    } catch {
      /* keep optimistic state; next refresh corrects it */
    }
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    try {
      await api.post('/notifications/read-all');
    } catch (err) {
      toast(getErrorMessage(err, 'Could not mark notifications as read'), 'error');
    }
  }, [toast]);

  const deleteNotification = useCallback(async (id: string) => {
    setNotifications((prev) => prev.filter((n) => n._id !== id));
    try {
      await api.delete(`/notifications/${id}`);
    } catch (err) {
      toast(getErrorMessage(err, 'Could not delete notification'), 'error');
    }
  }, [toast]);

  // Load initial data whenever the signed-in user changes.
  useEffect(() => {
    if (!token || !user?._id) {
      setConversations([]);
      setNotifications([]);
      setMessagesByConv({});
      setHasMoreByConv({});
      setCursorsByConv({});
      setTypingByConv({});
      pendingRef.current = {};
      return;
    }
    refreshConversations();
    refreshNotifications();
  }, [token, user?._id, refreshConversations, refreshNotifications]);

  // Realtime event wiring.
  useEffect(() => {
    if (!socket) return;

    const clearTypingFor = (convId: string, userId: string) => {
      setTypingByConv((prev) => {
        const list = prev[convId];
        if (!list || !list.some((t) => t.userId === userId)) return prev;
        const filtered = list.filter((t) => t.userId !== userId);
        const next = { ...prev };
        if (filtered.length === 0) delete next[convId];
        else next[convId] = filtered;
        return next;
      });
      const key = `${convId}:${userId}`;
      const timer = typingTimersRef.current.get(key);
      if (timer) {
        clearTimeout(timer);
        typingTimersRef.current.delete(key);
      }
    };

    const onMessageNew = (msg: Message) => {
      applyNewMessage(msg, { incrementUnread: true });
      if (msg.conversationId) clearTypingFor(msg.conversationId, msg.senderId?._id);
    };

    const onMessageUpdated = (msg: Message) => applyMessageUpdate(msg);
    const onMessageDeleted = (msg: Message) => applyMessageUpdate(msg);

    const onMessagesDelivered = (payload: { conversationId: string; userId: string }) => {
      if (!payload?.conversationId) return;
      const { conversationId, userId } = payload;
      setMessagesByConv((prev) => {
        const list = prev[conversationId];
        if (!list) return prev;
        const next = list.map((m) => {
          if (m.senderId?._id !== myIdRef.current || userId === myIdRef.current) return m;
          if (m.deliveredTo?.includes(userId)) return m;
          return { ...m, deliveredTo: [...(m.deliveredTo || []), userId] };
        });
        return { ...prev, [conversationId]: next };
      });
    };

    const onMessageRead = (payload: { conversationId: string; userId: string; readAt: string }) => {
      if (!payload?.conversationId) return;
      const { conversationId, userId } = payload;
      if (userId === myIdRef.current) {
        setConversations((prev) =>
          prev.map((c) => (c._id === conversationId && c.unreadCount !== 0 ? { ...c, unreadCount: 0 } : c))
        );
        return;
      }
      setMessagesByConv((prev) => {
        const list = prev[conversationId];
        if (!list) return prev;
        const next = list.map((m) => {
          if (m.senderId?._id !== myIdRef.current) return m;
          const deliveredTo = m.deliveredTo?.includes(userId) ? m.deliveredTo : [...(m.deliveredTo || []), userId];
          const readBy = m.readBy?.includes(userId) ? m.readBy : [...(m.readBy || []), userId];
          return { ...m, deliveredTo, readBy };
        });
        return { ...prev, [conversationId]: next };
      });
    };

    const onTypingUpdate = (payload: {
      conversationId: string;
      userId: string;
      fullName: string;
      username: string;
      isTyping: boolean;
    }) => {
      if (!payload?.conversationId || payload.userId === myIdRef.current) return;
      const { conversationId, userId, fullName, username, isTyping } = payload;
      if (!isTyping) {
        clearTypingFor(conversationId, userId);
        return;
      }
      setTypingByConv((prev) => {
        const list = prev[conversationId] || [];
        const entry: TypingUser = { userId, fullName, username };
        const exists = list.some((t) => t.userId === userId);
        return { ...prev, [conversationId]: exists ? list.map((t) => (t.userId === userId ? entry : t)) : [...list, entry] };
      });
      const key = `${conversationId}:${userId}`;
      const existingTimer = typingTimersRef.current.get(key);
      if (existingTimer) clearTimeout(existingTimer);
      typingTimersRef.current.set(
        key,
        setTimeout(() => clearTypingFor(conversationId, userId), 4000)
      );
    };

    const onConversationNew = (conv: Conversation) => upsertConversation(conv);

    const onConversationRefresh = async (payload: { conversationId: string }) => {
      if (!payload?.conversationId) return;
      try {
        const { data } = await api.get(`/conversations/${payload.conversationId}`);
        if (data?.conversation) upsertConversation(data.conversation);
      } catch (err) {
        const status = (err as { response?: { status?: number } })?.response?.status;
        if (status === 404) removeConversationLocal(payload.conversationId);
      }
    };

    const onConversationRemoved = (payload: { conversationId: string }) => {
      if (payload?.conversationId) removeConversationLocal(payload.conversationId);
    };

    const onConversationSettings = (payload: {
      conversationId: string;
      settings: { muted?: boolean; archived?: boolean; pinned?: boolean };
    }) => {
      if (!payload?.conversationId) return;
      setConversations((prev) =>
        prev.map((c) =>
          c._id === payload.conversationId ? { ...c, mySettings: { ...c.mySettings, ...payload.settings } } : c
        )
      );
    };

    const onNotificationNew = (notification: AppNotification) => {
      setNotifications((prev) => {
        if (prev.some((n) => n._id === notification._id)) return prev;
        return [notification, ...prev].slice(0, 60);
      });
      const conv = conversationsRef.current.find((c) => c._id === notification.conversationId);
      const isActive = activeIdRef.current === notification.conversationId;
      if (conv?.mySettings?.muted || isActive) return;

      const prefs = userRef.current?.settings?.notifications;
      if (prefs?.sound !== false) playBeep();
      toast(notification.title || 'New notification', 'info');

      if (prefs?.browserPush !== false && typeof window !== 'undefined' && 'Notification' in window && window.Notification.permission === 'granted') {
        try {
          const browserNotification = new window.Notification(notification.title || 'Chatly', {
            body: notification.message,
            icon: '/favicon.svg',
            tag: notification._id,
          });
          browserNotification.onclick = () => {
            window.focus();
            browserNotification.close();
          };
        } catch {
          /* browser notifications unavailable */
        }
      }
    };

    socket.on('message:new', onMessageNew);
    socket.on('message:updated', onMessageUpdated);
    socket.on('message:deleted', onMessageDeleted);
    socket.on('messages:delivered', onMessagesDelivered);
    socket.on('message:read', onMessageRead);
    socket.on('typing:update', onTypingUpdate);
    socket.on('conversation:new', onConversationNew);
    socket.on('conversation:refresh', onConversationRefresh);
    socket.on('conversation:removed', onConversationRemoved);
    socket.on('conversation:settings', onConversationSettings);
    socket.on('notification:new', onNotificationNew);

    return () => {
      socket.off('message:new', onMessageNew);
      socket.off('message:updated', onMessageUpdated);
      socket.off('message:deleted', onMessageDeleted);
      socket.off('messages:delivered', onMessagesDelivered);
      socket.off('message:read', onMessageRead);
      socket.off('typing:update', onTypingUpdate);
      socket.off('conversation:new', onConversationNew);
      socket.off('conversation:refresh', onConversationRefresh);
      socket.off('conversation:removed', onConversationRemoved);
      socket.off('conversation:settings', onConversationSettings);
      socket.off('notification:new', onNotificationNew);
    };
  }, [
    socket,
    applyNewMessage,
    applyMessageUpdate,
    upsertConversation,
    removeConversationLocal,
    toast,
  ]);

  // Cleanup typing timers when the provider unmounts.
  useEffect(() => {
    const timers = typingTimersRef.current;
    return () => {
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    };
  }, []);

  // When a conversation is opened we clear its unread badge immediately.
  useEffect(() => {
    if (!connected || !activeConversationId) return;
    markRead(activeConversationId);
  }, [connected, activeConversationId, markRead]);

  const unreadTotal = useMemo(
    () => conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0),
    [conversations]
  );
  const unreadNotifications = useMemo(() => notifications.filter((n) => !n.isRead).length, [notifications]);

  const getConversation = useCallback(
    (id: string) => conversations.find((c) => c._id === id),
    [conversations]
  );

  const value = useMemo<ChatContextValue>(
    () => ({
      conversations,
      loadingConversations,
      refreshConversations,
      getConversation,
      ensureConversation,
      upsertConversation,
      removeConversationLocal,
      updateConversationSettings,
      unreadTotal,
      notifications,
      unreadNotifications,
      refreshNotifications,
      markNotificationRead,
      markAllNotificationsRead,
      deleteNotification,
      messagesByConv,
      hasMoreByConv,
      loadingMessages,
      loadingOlder,
      loadInitialMessages,
      loadOlderMessages,
      sendMessage,
      editMessage,
      deleteMessage,
      toggleReaction,
      forwardMessage,
      typingByConv,
      emitTyping,
      markRead,
      activeConversationId,
      setActiveConversationId,
    }),
    [
      conversations,
      loadingConversations,
      refreshConversations,
      getConversation,
      ensureConversation,
      upsertConversation,
      removeConversationLocal,
      updateConversationSettings,
      unreadTotal,
      notifications,
      unreadNotifications,
      refreshNotifications,
      markNotificationRead,
      markAllNotificationsRead,
      deleteNotification,
      messagesByConv,
      hasMoreByConv,
      loadingMessages,
      loadingOlder,
      loadInitialMessages,
      loadOlderMessages,
      sendMessage,
      editMessage,
      deleteMessage,
      toggleReaction,
      forwardMessage,
      typingByConv,
      emitTyping,
      markRead,
      activeConversationId,
      setActiveConversationId,
    ]
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat(): ChatContextValue {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error('useChat must be used inside ChatProvider');
  return ctx;
}
