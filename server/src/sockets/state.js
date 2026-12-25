/**
 * Shared realtime state: Socket.IO server instance and the presence registry.
 * Kept in a tiny module so controllers and socket handlers can use it without
 * circular imports.
 */
let ioInstance = null;

export function setIO(io) {
  ioInstance = io;
}

export function getIO() {
  return ioInstance;
}

/** userId -> Set of socket ids currently connected */
const connections = new Map();

export const presence = {
  add(userId, socketId) {
    const id = String(userId);
    if (!connections.has(id)) connections.set(id, new Set());
    connections.get(id).add(socketId);
    return connections.get(id).size;
  },
  remove(userId, socketId) {
    const id = String(userId);
    const set = connections.get(id);
    if (!set) return 0;
    set.delete(socketId);
    if (set.size === 0) connections.delete(id);
    return set.size;
  },
  isOnline(userId) {
    return connections.has(String(userId));
  },
  socketIds(userId) {
    return [...(connections.get(String(userId)) || [])];
  },
  onlineUserIds() {
    return [...connections.keys()];
  },
  count() {
    return connections.size;
  },
  clear() {
    connections.clear();
  },
};
