import { presence } from '../sockets/state.js';

/**
 * Shape a user document for API responses. Never exposes passwordHash or
 * private token fields. Presence is masked according to the user's privacy
 * settings unless `self` is true.
 */
export function publicUser(user, { self = false } = {}) {
  if (!user) return null;
  const u = typeof user.toObject === 'function' ? user.toObject() : user;
  const privacy = u.settings?.privacy || {};
  const online = presence.isOnline(u._id);
  const hideOnline = !self && privacy.showOnlineStatus === false;
  const hideLastSeen = !self && privacy.showLastSeen === false;

  const out = {
    _id: String(u._id),
    fullName: u.fullName,
    username: u.username,
    profilePicture: u.profilePicture || '',
    bio: u.bio || '',
    status: hideOnline ? 'offline' : online ? 'online' : 'offline',
    lastSeen: hideLastSeen ? null : u.lastSeen,
    role: u.role || 'user',
    createdAt: u.createdAt,
  };

  if (self) {
    out.email = u.email;
    out.emailVerified = Boolean(u.emailVerified);
    out.accountStatus = u.accountStatus || 'active';
    out.settings = {
      theme: u.settings?.theme || 'light',
      language: u.settings?.language || 'en',
      notifications: {
        messages: u.settings?.notifications?.messages !== false,
        groups: u.settings?.notifications?.groups !== false,
        sound: u.settings?.notifications?.sound !== false,
        browserPush: u.settings?.notifications?.browserPush !== false,
      },
      privacy: {
        showOnlineStatus: privacy.showOnlineStatus !== false,
        showLastSeen: privacy.showLastSeen !== false,
        readReceipts: privacy.readReceipts !== false,
        allowSearchByEmail: privacy.allowSearchByEmail !== false,
      },
    };
    out.blocked = (u.blocked || []).map(String);
  }

  return out;
}

/** Compact user summary used inside conversations / messages. */
export function userSummary(user, { selfId = null, online = null } = {}) {
  if (!user) return null;
  const u = typeof user.toObject === 'function' ? user.toObject() : user;
  const privacy = u.settings?.privacy || {};
  const isSelf = selfId && String(u._id) === String(selfId);
  const isOnline = online !== null ? online : presence.isOnline(u._id);
  const hideOnline = !isSelf && privacy.showOnlineStatus === false;
  const hideLastSeen = !isSelf && privacy.showLastSeen === false;
  return {
    _id: String(u._id),
    fullName: u.fullName,
    username: u.username,
    profilePicture: u.profilePicture || '',
    bio: u.bio || '',
    status: hideOnline ? 'offline' : isOnline ? 'online' : 'offline',
    lastSeen: hideLastSeen ? null : u.lastSeen,
    role: u.role || 'user',
  };
}
