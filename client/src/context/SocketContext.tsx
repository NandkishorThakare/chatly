import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { io, type Socket } from 'socket.io-client';
import { SOCKET_URL } from '../lib/api';
import type { PresenceEntry } from '../types';
import { useAuth } from './AuthContext';

interface SocketContextValue {
  socket: Socket | null;
  connected: boolean;
  presence: Record<string, PresenceEntry>;
}

const SocketContext = createContext<SocketContextValue | null>(null);

export function SocketProvider({ children }: { children: ReactNode }) {
  const { token } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [presence, setPresence] = useState<Record<string, PresenceEntry>>({});

  useEffect(() => {
    if (!token) {
      setSocket(null);
      setConnected(false);
      setPresence({});
      return;
    }

    const s = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 800,
      reconnectionDelayMax: 5000,
      timeout: 15000,
    });
    setSocket(s);

    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onPresence = (payload: { userId: string; online: boolean; lastSeen: string | null }) => {
      setPresence((prev) => ({
        ...prev,
        [payload.userId]: {
          online: payload.online,
          lastSeen: payload.lastSeen ?? prev[payload.userId]?.lastSeen ?? null,
        },
      }));
    };
    const onConnectError = (err: Error) => {
      if (err.message === 'unauthorized' || err.message === 'account_suspended') {
        window.dispatchEvent(new CustomEvent('chatly:unauthorized'));
      }
    };

    s.on('connect', onConnect);
    s.on('disconnect', onDisconnect);
    s.on('presence:update', onPresence);
    s.on('connect_error', onConnectError);

    return () => {
      s.off('connect', onConnect);
      s.off('disconnect', onDisconnect);
      s.off('presence:update', onPresence);
      s.off('connect_error', onConnectError);
      s.disconnect();
      setSocket(null);
      setConnected(false);
    };
  }, [token]);

  const value = useMemo(() => ({ socket, connected, presence }), [socket, connected, presence]);
  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export function useSocket(): SocketContextValue {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket must be used inside SocketProvider');
  return ctx;
}
