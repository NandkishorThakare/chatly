import axios from 'axios';

/** Backend origin without trailing slash or "/api" suffix. Empty string = same origin (Vite proxy). */
export const SERVER_ORIGIN = (import.meta.env.VITE_API_URL || '')
  .trim()
  .replace(/\/+$/, '')
  .replace(/\/api$/, '');

export const API_BASE = SERVER_ORIGIN ? `${SERVER_ORIGIN}/api` : '/api';
export const SOCKET_URL = SERVER_ORIGIN || window.location.origin;

const TOKEN_KEY = 'chatly_token';

export const tokenStore = {
  get(): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set(token: string, remember: boolean) {
    this.clear();
    try {
      (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
    } catch {
      /* storage may be unavailable (private mode) */
    }
  },
  clear() {
    try {
      localStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(TOKEN_KEY);
    } catch {
      /* ignore */
    }
  },
};

export const api = axios.create({ baseURL: API_BASE, timeout: 25000 });

api.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const hadAuth = Boolean(error?.config?.headers?.Authorization);
    if (hadAuth && error?.response?.status === 401) {
      // Let the AuthProvider clear the session. Imported lazily to avoid circular deps.
      window.dispatchEvent(new CustomEvent('chatly:unauthorized'));
    }
    return Promise.reject(error);
  }
);

export function getErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string } | undefined;
    if (data?.message) return data.message;
    if (error.code === 'ECONNABORTED') return 'The request timed out. Please check your connection and try again.';
    if (!error.response) return 'Network error. Please check your internet connection and try again.';
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

/** Converts server-relative media paths ("/uploads/...") to absolute URLs. */
export function resolveMediaUrl(url?: string | null): string {
  if (!url) return '';
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  return `${SERVER_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`;
}

export interface UploadResult {
  url: string;
  publicId: string;
  name: string;
  size: number;
  mimeType: string;
  kind: 'image' | 'video' | 'audio' | 'file';
  messageType: 'image' | 'video' | 'audio' | 'file';
}

export async function uploadWithProgress(
  url: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<UploadResult> {
  const form = new FormData();
  form.append('file', file);
  const { data } = await api.post(url, form, {
    timeout: 120000,
    onUploadProgress: (event) => {
      if (!onProgress) return;
      const total = event.total || file.size;
      if (total > 0) onProgress(Math.min(99, Math.round((event.loaded / total) * 100)));
    },
  });
  onProgress?.(100);
  return data.file as UploadResult;
}
