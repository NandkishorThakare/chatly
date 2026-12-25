import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { authenticateToken } from '../middleware/auth.js';
import { Conversation } from '../models/Conversation.js';
import { User } from '../models/User.js';
import { createMessage, markConversationRead, markDelivered } from '../services/message.service.js';
import { ApiError } from '../utils/ApiError.js';
import { createMessageSchema } from '../validation/schemas.js';
import { presence, setIO } from './state.js';

const OBJECT_ID_RE = /^[a-f\d]{24}$/i;

function parseSendPayload(payload) {
  if (!payload || typeof payload !== 'object') return { error: 'Invalid message payload' };
  const { conversationId, ...rest } = payload;
  if (!OBJECT_ID_RE.test(String(conversationId || ''))) return { error: 'Invalid conversation id' };
  const parsed = createMessageSchema.body.safeParse(rest);
  if (!parsed.success) {
    return { error: parsed.error.issues?.[0]?.message || 'Invalid message' };
  }
  return { conversationId: String(conversationId), input: parsed.data };
}

function safeError(err, fallback) {
  if (err instanceof ApiError) return err.message;
  console.error('[socket] unexpected error:', err);
  return fallback;
}

/** True when the DB connection has already been closed (e.g. during shutdown or tests). */
function isDbClosedError(err) {
  const name = err?.name || '';
  const message = err?.message || '';
  return (
    name === 'MongoNotConnectedError' ||
    name === 'MongoClientClosedError' ||
    name === 'MongoTopologyClosedError' ||
    /client was closed|client must be connected|topology is closed/i.test(message)
  );
}

/** Broadcasts a presence change, respecting the user's privacy preferences. */
function emitPresence(io, user, online, lastSeen) {
  const privacy = user?.settings?.privacy || {};
  io.emit('presence:update', {
    userId: String(user._id),
    online: privacy.showOnlineStatus === false ? false : Boolean(online),
    lastSeen: privacy.showLastSeen === false ? null : lastSeen ?? user.lastSeen ?? null,
  });
}

async function handleConnection(io, socket) {
  const user = socket.user;
  const userId = String(user._id);

  // Register every event handler synchronously so events emitted by the client
  // immediately after "connect" are never lost while async setup is running.
  socket.on('conversation:join', async (payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    try {
      const conversationId = String(payload?.conversationId || '');
      if (!OBJECT_ID_RE.test(conversationId)) return reply({ ok: false, error: 'Invalid conversation id' });
      const member = await Conversation.exists({ _id: conversationId, 'participants.user': user._id });
      if (!member) return reply({ ok: false, error: 'Conversation not found' });
      await socket.join(`conversation:${conversationId}`);
      return reply({ ok: true });
    } catch (err) {
      return reply({ ok: false, error: safeError(err, 'Could not join conversation') });
    }
  });

  socket.on('typing', async (payload) => {
    try {
      const conversationId = String(payload?.conversationId || '');
      if (!OBJECT_ID_RE.test(conversationId)) return;
      const member = await Conversation.exists({ _id: conversationId, 'participants.user': user._id });
      if (!member) return;
      socket.to(`conversation:${conversationId}`).emit('typing:update', {
        conversationId,
        userId,
        fullName: user.fullName || '',
        username: user.username || '',
        isTyping: Boolean(payload?.isTyping),
      });
    } catch (err) {
      console.error('[socket] typing error:', err);
    }
  });

  socket.on('message:send', async (payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    try {
      const parsed = parseSendPayload(payload);
      if (parsed.error) return reply({ ok: false, error: parsed.error });
      const message = await createMessage({
        userId: user._id,
        conversationId: parsed.conversationId,
        input: parsed.input,
      });
      return reply({ ok: true, message });
    } catch (err) {
      return reply({ ok: false, error: safeError(err, 'Could not send message') });
    }
  });

  socket.on('message:read', async (payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    try {
      const conversationId = String(payload?.conversationId || '');
      if (!OBJECT_ID_RE.test(conversationId)) return reply({ ok: false, error: 'Invalid conversation id' });
      const freshUser = await User.findById(user._id);
      if (!freshUser) return reply({ ok: false, error: 'Account not found' });
      const result = await markConversationRead(conversationId, freshUser);
      return reply({ ok: true, readAt: result.readAt });
    } catch (err) {
      return reply({ ok: false, error: safeError(err, 'Could not mark as read') });
    }
  });

  let cleanedUp = false;
  const cleanup = async () => {
    if (cleanedUp) return;
    cleanedUp = true;
    const remaining = presence.remove(userId, socket.id);
    if (remaining > 0) return;
    const now = new Date();
    try {
      await User.updateOne({ _id: user._id }, { $set: { status: 'offline', lastSeen: now } });
      const fresh = await User.findById(user._id).select('settings.privacy lastSeen').lean();
      emitPresence(io, fresh || user, false, now);
    } catch (err) {
      // During shutdown the database may close before sockets finish disconnecting.
      if (!isDbClosedError(err)) console.error('[socket] disconnect error:', err);
    }
  };
  socket.on('disconnect', cleanup);

  socket.join(`user:${userId}`);

  try {
    // Join every conversation room the user is a member of so realtime events arrive.
    const conversations = await Conversation.find({ 'participants.user': user._id }).select('_id').lean();
    if (!socket.connected) return;
    const conversationIds = conversations.map((c) => String(c._id));
    for (const cid of conversationIds) socket.join(`conversation:${cid}`);

    // Anything sent while this user was offline is now delivered to them.
    await Promise.allSettled(conversationIds.map((cid) => markDelivered(cid, user._id)));
  } catch (err) {
    console.error('[socket] connection setup failed:', err);
    socket.disconnect(true);
    return;
  }

  if (!socket.connected) return;
  if (socket.data.firstConnection) {
    User.updateOne({ _id: user._id }, { $set: { status: 'online' } }).catch(() => {});
    emitPresence(io, user, true, user.lastSeen ?? null);
  }
}

/**
 * Creates the Socket.IO server, attaches authentication and realtime handlers,
 * and registers it as the shared instance used by controllers/services.
 */
export function initSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin(origin, callback) {
        if (!origin || env.clientUrls.includes(origin) || env.clientUrls.includes('*')) return callback(null, true);
        return callback(null, false);
      },
      credentials: true,
    },
    pingInterval: 25000,
    pingTimeout: 20000,
    maxHttpBufferSize: 1_000_000,
  });

  setIO(io);

  io.use(async (socket, next) => {
    try {
      const header = socket.handshake.headers?.authorization || '';
      const token = socket.handshake.auth?.token || (header.startsWith('Bearer ') ? header.slice(7).trim() : null);
      const { user, session } = await authenticateToken(token);
      socket.user = user;
      socket.sessionId = String(session._id);
      // Track presence before the connection is acknowledged so a REST request
      // fired right after "connect" already sees this user as online.
      const count = presence.add(String(user._id), socket.id);
      socket.data.firstConnection = count === 1;
      return next();
    } catch (err) {
      const code = err instanceof ApiError && err.statusCode === 403 ? 'account_suspended' : 'unauthorized';
      return next(new Error(code));
    }
  });

  io.on('connection', (socket) => {
    handleConnection(io, socket).catch((err) => {
      console.error('[socket] connection setup failed:', err);
      socket.disconnect(true);
    });
  });

  return io;
}
