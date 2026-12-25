import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, tokenStore } from '../lib/api';
import type { User } from '../types';
import { useTheme } from './ThemeContext';

interface AuthContextValue {
  user: User | null;
  token: string | null;
  loading: boolean;
  signIn: (payload: { token: string; user: User }, remember: boolean) => void;
  signOut: (options?: { silent?: boolean }) => Promise<void>;
  refreshMe: () => Promise<User | null>;
  setUser: (user: User) => void;
  updateUser: (patch: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => tokenStore.get());
  const [user, setUserState] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const { setTheme } = useTheme();

  const clearLocalSession = useCallback(() => {
    tokenStore.clear();
    setToken(null);
    setUserState(null);
  }, []);

  const signIn = useCallback(
    (payload: { token: string; user: User }, remember: boolean) => {
      tokenStore.set(payload.token, remember);
      setToken(payload.token);
      setUserState(payload.user);
      if (payload.user.settings?.theme) setTheme(payload.user.settings.theme);
    },
    [setTheme]
  );

  const signOut = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!options?.silent) {
        try {
          await api.post('/auth/logout');
        } catch {
          /* the local token is cleared regardless */
        }
      }
      clearLocalSession();
    },
    [clearLocalSession]
  );

  const refreshMe = useCallback(async (): Promise<User | null> => {
    if (!tokenStore.get()) {
      setUserState(null);
      return null;
    }
    try {
      const { data } = await api.get('/auth/me');
      setUserState(data.user);
      if (data.user?.settings?.theme) setTheme(data.user.settings.theme);
      return data.user as User;
    } catch {
      clearLocalSession();
      return null;
    }
  }, [clearLocalSession, setTheme]);

  const setUser = useCallback((next: User) => setUserState(next), []);
  const updateUser = useCallback((patch: Partial<User>) => setUserState((prev) => (prev ? { ...prev, ...patch } : prev)), []);

  // Load the signed-in user once on startup.
  useEffect(() => {
    let active = true;
    (async () => {
      const stored = tokenStore.get();
      if (!stored) {
        setLoading(false);
        return;
      }
      try {
        const { data } = await api.get('/auth/me');
        if (!active) return;
        setUserState(data.user);
        if (data.user?.settings?.theme) setTheme(data.user.settings.theme);
      } catch {
        if (active) clearLocalSession();
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // React to expired / revoked sessions detected by the API or socket layers.
  useEffect(() => {
    const onUnauthorized = () => {
      clearLocalSession();
    };
    window.addEventListener('chatly:unauthorized', onUnauthorized);
    return () => window.removeEventListener('chatly:unauthorized', onUnauthorized);
  }, [clearLocalSession]);

  const value = useMemo<AuthContextValue>(
    () => ({ user, token, loading, signIn, signOut, refreshMe, setUser, updateUser }),
    [user, token, loading, signIn, signOut, refreshMe, setUser, updateUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
