import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Flag,
  MessageSquareText,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  UserCheck,
  UserCog,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import { cn, formatMemberSince, formatRelative } from '../lib/utils';
import type { AdminReport, AdminStats, AdminUser, Pagination } from '../types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Avatar, Badge, Button, ConfirmDialog, EmptyState, PageLoader, Skeleton } from '../components/ui';
import { PageHeader } from './AppLayout';

type Tab = 'overview' | 'users' | 'reports';

const REASON_LABELS: Record<string, string> = {
  spam: 'Spam',
  harassment: 'Harassment or bullying',
  inappropriate: 'Inappropriate content',
  impersonation: 'Impersonation',
  scam: 'Scam or fraud',
  other: 'Other',
};

const STATUS_TONES: Record<string, 'emerald' | 'amber' | 'rose' | 'slate'> = {
  active: 'emerald',
  suspended: 'rose',
  deleted: 'slate',
  open: 'amber',
  resolved: 'emerald',
  dismissed: 'slate',
};

function shortDay(dateKey: string): string {
  const d = new Date(`${dateKey}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateKey;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export default function Admin() {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const isAdmin = user?.role === 'admin';

  const [tab, setTab] = useState<Tab>('overview');

  if (!isAdmin) {
    return (
      <div className="flex h-full items-center justify-center">
        <EmptyState
          icon={ShieldAlert}
          title="Admins only"
          description="You don't have permission to view the admin dashboard. If you believe this is a mistake, contact an administrator."
          action={
            <Button onClick={() => navigate('/app')} leftIcon={<MessageSquareText className="h-4 w-4" />}>
              Back to chats
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader
        title="Admin dashboard"
        subtitle="Monitor activity, manage users and review reports"
        actions={
          <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80" role="tablist" aria-label="Admin sections">
            {(
              [
                { key: 'overview', label: 'Overview', icon: BarChart3 },
                { key: 'users', label: 'Users', icon: Users },
                { key: 'reports', label: 'Reports', icon: Flag },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => setTab(t.key)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:text-sm',
                  tab === t.key
                    ? 'bg-white text-indigo-600 shadow-sm dark:bg-slate-900 dark:text-indigo-300'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                )}
              >
                <t.icon className="h-4 w-4" />
                <span className="hidden sm:inline">{t.label}</span>
              </button>
            ))}
          </div>
        }
      />

      <div className="flex-1 overflow-y-auto p-4 scrollbar-thin sm:p-6">
        <div className="mx-auto w-full max-w-6xl">
          {tab === 'overview' && <Overview />}
          {tab === 'users' && <UsersPanel currentUserId={user?._id || ''} />}
          {tab === 'reports' && <ReportsPanel />}
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── Overview ───────────────────────── */

function Overview() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/admin/stats');
      setStats(data);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load dashboard statistics'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !stats) {
    return (
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <div key={i} className="card space-y-2.5 p-4">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-7 w-16" />
              <Skeleton className="h-3 w-32" />
            </div>
          ))}
        </div>
        <div className="card p-5">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="mt-4 h-44 w-full" />
        </div>
      </div>
    );
  }

  if (error && !stats) {
    return (
      <div className="card p-8 text-center">
        <p className="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>
        <Button className="mt-4" variant="outline" onClick={() => void load()} leftIcon={<RefreshCw className="h-4 w-4" />}>
          Try again
        </Button>
      </div>
    );
  }

  if (!stats) return null;
  const t = stats.totals;

  const cards: { label: string; value: number; hint: string; icon: typeof Users; tone: string }[] = [
    { label: 'Total users', value: t.totalUsers, hint: `${t.newUsers7d} new in the last 7 days`, icon: Users, tone: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300' },
    { label: 'Online now', value: t.onlineUsers, hint: `${t.activeUsers} active this week`, icon: Activity, tone: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300' },
    { label: 'Total messages', value: t.totalMessages, hint: `${t.messagesToday} sent today (UTC)`, icon: MessageSquareText, tone: 'bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300' },
    { label: 'Conversations', value: t.totalConversations, hint: `${t.groupConversations} groups · ${t.directConversations} direct`, icon: Users, tone: 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300' },
    { label: 'Suspended users', value: t.suspendedUsers, hint: 'Accounts blocked from signing in', icon: ShieldOff, tone: 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300' },
    { label: 'Open reports', value: t.openReports, hint: `${t.totalReports} reports in total`, icon: Flag, tone: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300' },
    { label: 'New users (7d)', value: t.newUsers7d, hint: 'Registrations in the last 7 days', icon: UserCheck, tone: 'bg-teal-50 text-teal-600 dark:bg-teal-500/15 dark:text-teal-300' },
    { label: 'Active users (7d)', value: t.activeUsers, hint: 'Seen online in the last 7 days', icon: UserCog, tone: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' },
  ];

  const maxMessages = Math.max(1, ...stats.daily.map((d) => d.messages));
  const maxUsers = Math.max(1, ...stats.daily.map((d) => d.newUsers));
  const weekMessages = stats.daily.reduce((sum, d) => sum + d.messages, 0);
  const weekUsers = stats.daily.reduce((sum, d) => sum + d.newUsers, 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Last updated {formatRelative(stats.generatedAt)}
        </p>
        <Button size="sm" variant="outline" onClick={() => void load()} loading={loading} leftIcon={<RefreshCw className="h-4 w-4" />}>
          Refresh
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="card p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{c.label}</p>
                <p className="mt-1.5 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">{c.value.toLocaleString()}</p>
              </div>
              <span className={cn('inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', c.tone)}>
                <c.icon className="h-5 w-5" />
              </span>
            </div>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{c.hint}</p>
          </div>
        ))}
      </div>

      {/* 7-day activity chart */}
      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Activity — last 7 days</h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Messages sent and new registrations per day (UTC).</p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span className="h-2.5 w-2.5 rounded-sm bg-indigo-500" /> Messages ({weekMessages})
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> New users ({weekUsers})
            </span>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-7 gap-2 sm:gap-4" role="img" aria-label="Bar chart of messages and new users over the last 7 days">
          {stats.daily.map((d) => {
            const msgPct = Math.round((d.messages / maxMessages) * 100);
            const userPct = Math.round((d.newUsers / maxUsers) * 100);
            return (
              <div key={d.date} className="flex flex-col items-center gap-2">
                <div className="flex h-40 w-full items-end justify-center gap-1 sm:gap-2">
                  <div
                    className="group relative flex w-1/2 max-w-[22px] items-end justify-center"
                    style={{ height: '100%' }}
                    title={`${shortDay(d.date)}: ${d.messages} message${d.messages === 1 ? '' : 's'}`}
                  >
                    <div
                      className={cn(
                        'w-full rounded-t-md bg-indigo-500 transition-all dark:bg-indigo-400',
                        d.messages === 0 && 'min-h-[3px] bg-indigo-200 dark:bg-indigo-500/30'
                      )}
                      style={{ height: `${d.messages === 0 ? 0 : Math.max(msgPct, 4)}%` }}
                    />
                    <span className="pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white opacity-0 transition group-hover:opacity-100 dark:bg-slate-700">
                      {d.messages}
                    </span>
                  </div>
                  <div
                    className="group relative flex w-1/2 max-w-[22px] items-end justify-center"
                    style={{ height: '100%' }}
                    title={`${shortDay(d.date)}: ${d.newUsers} new user${d.newUsers === 1 ? '' : 's'}`}
                  >
                    <div
                      className={cn(
                        'w-full rounded-t-md bg-emerald-500 transition-all dark:bg-emerald-400',
                        d.newUsers === 0 && 'min-h-[3px] bg-emerald-200 dark:bg-emerald-500/30'
                      )}
                      style={{ height: `${d.newUsers === 0 ? 0 : Math.max(userPct, 4)}%` }}
                    />
                    <span className="pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white opacity-0 transition group-hover:opacity-100 dark:bg-slate-700">
                      {d.newUsers}
                    </span>
                  </div>
                </div>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{shortDay(d.date)}</span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

/* ───────────────────────── Users ───────────────────────── */

function UsersPanel({ currentUserId }: { currentUserId: string }) {
  const { toast } = useToast();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 10, total: 0, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [queryInput, setQueryInput] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [role, setRole] = useState('');
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);

  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ user: AdminUser; action: 'suspend' | 'activate' } | null>(null);

  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      setQuery(queryInput.trim());
      setPage(1);
    }, 350);
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
  }, [queryInput]);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const params: Record<string, string | number> = { page, limit: 10 };
        if (query) params.q = query;
        if (status) params.status = status;
        if (role) params.role = role;
        const { data } = await api.get('/admin/users', { params });
        if (!active) return;
        setUsers(data.users || []);
        setPagination(data.pagination || { page, limit: 10, total: 0, pages: 1 });
      } catch (err) {
        if (!active) return;
        setError(getErrorMessage(err, 'Could not load users'));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [page, query, status, role, reloadKey]);

  const applyUpdate = async (target: AdminUser, patch: { accountStatus?: 'active' | 'suspended'; role?: 'user' | 'admin' }, successMessage: string) => {
    setUpdatingId(target._id);
    try {
      await api.patch(`/admin/users/${target._id}`, patch);
      toast(successMessage, 'success');
      setConfirm(null);
      setReloadKey((k) => k + 1);
    } catch (err) {
      toast(getErrorMessage(err, 'Could not update this user'), 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  const hasFilters = Boolean(query || status || role);

  return (
    <div className="space-y-4">
      <div className="card p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="min-w-0 flex-1">
            <label htmlFor="admin-user-search" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Search users
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="admin-user-search"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder="Name, username or email…"
                className="field-input h-11 rounded-xl pl-10 pr-10"
              />
              {queryInput && (
                <button
                  type="button"
                  onClick={() => setQueryInput('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:flex">
            <div>
              <label htmlFor="admin-user-status" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Status
              </label>
              <select
                id="admin-user-status"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
                className="field-input h-11 rounded-xl sm:w-40"
              >
                <option value="">All (except deleted)</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
                <option value="deleted">Deleted</option>
              </select>
            </div>
            <div>
              <label htmlFor="admin-user-role" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Role
              </label>
              <select
                id="admin-user-role"
                value={role}
                onChange={(e) => {
                  setRole(e.target.value);
                  setPage(1);
                }}
                className="field-input h-11 rounded-xl sm:w-36"
              >
                <option value="">All roles</option>
                <option value="user">User</option>
                <option value="admin">Admin</option>
              </select>
            </div>
          </div>
          {hasFilters && (
            <Button
              variant="ghost"
              className="h-11"
              onClick={() => {
                setQueryInput('');
                setStatus('');
                setRole('');
                setPage(1);
              }}
            >
              Clear filters
            </Button>
          )}
        </div>
      </div>

      <div className="card overflow-hidden">
        {loading && users.length === 0 ? (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-3.5">
                <Skeleton className="h-10 w-10 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-40" />
                  <Skeleton className="h-3 w-56" />
                </div>
                <Skeleton className="h-8 w-24 rounded-lg" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="p-8 text-center">
            <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>
            <Button className="mt-4" variant="outline" onClick={() => setReloadKey((k) => k + 1)} leftIcon={<RefreshCw className="h-4 w-4" />}>
              Try again
            </Button>
          </div>
        ) : users.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No users found"
            description={hasFilters ? 'Try adjusting your search or filters to find the user you are looking for.' : 'No users have registered yet.'}
            action={
              hasFilters ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    setQueryInput('');
                    setStatus('');
                    setRole('');
                    setPage(1);
                  }}
                >
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold sm:px-5">User</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Role</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Joined</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold sm:px-5">Actions</th>
                </tr>
              </thead>
              <tbody className={cn('divide-y divide-slate-100 dark:divide-slate-800', loading && 'opacity-60')}>
                {users.map((u) => {
                  const isSelf = u._id === currentUserId;
                  const busy = updatingId === u._id;
                  const isDeleted = u.accountStatus === 'deleted';
                  return (
                    <tr key={u._id} className="align-middle transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 sm:px-5">
                        <div className="flex items-center gap-3">
                          <Avatar
                            user={{ fullName: u.fullName, username: u.username, profilePicture: u.profilePicture }}
                            size="sm"
                            online={u.status === 'online'}
                            showStatus
                          />
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 truncate text-sm font-bold text-slate-900 dark:text-white">
                              {u.fullName}
                              {isSelf && <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">You</span>}
                            </p>
                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                              @{u.username}
                              {u.email ? ` · ${u.email}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={u.role === 'admin' ? 'indigo' : 'slate'}>{u.role === 'admin' ? 'Admin' : 'User'}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col items-start gap-1">
                          <Badge tone={STATUS_TONES[u.accountStatus] || 'slate'}>{u.accountStatus}</Badge>
                          {!u.emailVerified && !isDeleted && <span className="text-[11px] text-amber-600 dark:text-amber-300">Email not verified</span>}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500 dark:text-slate-400">{formatMemberSince(u.createdAt)}</td>
                      <td className="px-4 py-3 sm:px-5">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {isDeleted ? (
                            <span className="text-xs text-slate-400">Account deleted</span>
                          ) : (
                            <>
                              {u.accountStatus === 'suspended' ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  loading={busy}
                                  disabled={isSelf}
                                  title={isSelf ? 'You cannot change your own account status' : undefined}
                                  onClick={() => setConfirm({ user: u, action: 'activate' })}
                                  leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                                >
                                  Unsuspend
                                </Button>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="danger-outline"
                                  loading={busy}
                                  disabled={isSelf}
                                  title={isSelf ? 'You cannot suspend your own account' : undefined}
                                  onClick={() => setConfirm({ user: u, action: 'suspend' })}
                                  leftIcon={<ShieldOff className="h-3.5 w-3.5" />}
                                >
                                  Suspend
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="outline"
                                loading={busy}
                                disabled={isSelf}
                                title={isSelf ? 'You cannot change your own role' : undefined}
                                onClick={() =>
                                  void applyUpdate(
                                    u,
                                    { role: u.role === 'admin' ? 'user' : 'admin' },
                                    u.role === 'admin' ? `${u.fullName} is now a regular user` : `${u.fullName} is now an admin`
                                  )
                                }
                                leftIcon={u.role === 'admin' ? <UserCog className="h-3.5 w-3.5" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                              >
                                {u.role === 'admin' ? 'Demote' : 'Make admin'}
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!error && (users.length > 0 || pagination.total > 0) && (
          <Pagination
            pagination={pagination}
            onPageChange={setPage}
            disabled={loading}
            label={`${pagination.total} user${pagination.total === 1 ? '' : 's'}`}
          />
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirm)}
        tone={confirm?.action === 'suspend' ? 'danger' : 'primary'}
        title={confirm?.action === 'suspend' ? 'Suspend this user?' : 'Reactivate this user?'}
        description={
          confirm?.action === 'suspend'
            ? `${confirm.user.fullName} will be signed out of all devices and won't be able to sign in until you unsuspend the account.`
            : confirm
              ? `${confirm.user.fullName} will be able to sign in and use Chatly again.`
              : undefined
        }
        confirmLabel={confirm?.action === 'suspend' ? 'Suspend user' : 'Unsuspend user'}
        loading={Boolean(confirm && updatingId === confirm.user._id)}
        onConfirm={() => {
          if (!confirm) return;
          if (confirm.action === 'suspend') {
            void applyUpdate(confirm.user, { accountStatus: 'suspended' }, `${confirm.user.fullName} has been suspended`);
          } else {
            void applyUpdate(confirm.user, { accountStatus: 'active' }, `${confirm.user.fullName} has been reactivated`);
          }
        }}
        onClose={() => {
          if (!updatingId) setConfirm(null);
        }}
      />
    </div>
  );
}

/* ───────────────────────── Reports ───────────────────────── */

function ReportsPanel() {
  const { toast } = useToast();
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 10, total: 0, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('open');
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const params: Record<string, string | number> = { page, limit: 10 };
        if (status) params.status = status;
        const { data } = await api.get('/admin/reports', { params });
        if (!active) return;
        setReports(data.reports || []);
        setPagination(data.pagination || { page, limit: 10, total: 0, pages: 1 });
      } catch (err) {
        if (!active) return;
        setError(getErrorMessage(err, 'Could not load reports'));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [status, page, reloadKey]);

  const review = async (report: AdminReport, next: 'resolved' | 'dismissed') => {
    setUpdatingId(report._id);
    try {
      await api.patch(`/admin/reports/${report._id}`, { status: next });
      toast(next === 'resolved' ? 'Report marked as resolved' : 'Report dismissed', 'success');
      // If filtering by "open" the reviewed report no longer belongs in the list.
      if (status === 'open') {
        setReports((prev) => prev.filter((r) => r._id !== report._id));
        setPagination((p) => ({ ...p, total: Math.max(0, p.total - 1) }));
        if (reports.length === 1 && page > 1) setPage((p) => p - 1);
      } else {
        setReloadKey((k) => k + 1);
      }
    } catch (err) {
      toast(getErrorMessage(err, 'Could not update this report'), 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  const filterOptions = [
    { value: 'open', label: 'Open' },
    { value: 'resolved', label: 'Resolved' },
    { value: 'dismissed', label: 'Dismissed' },
    { value: '', label: 'All' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80" role="tablist" aria-label="Report status filter">
          {filterOptions.map((opt) => (
            <button
              key={opt.value || 'all'}
              type="button"
              role="tab"
              aria-selected={status === opt.value}
              onClick={() => {
                setStatus(opt.value);
                setPage(1);
              }}
              className={cn(
                'rounded-lg px-3.5 py-1.5 text-sm font-semibold transition',
                status === opt.value
                  ? 'bg-white text-indigo-600 shadow-sm dark:bg-slate-900 dark:text-indigo-300'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <Button size="sm" variant="outline" onClick={() => setReloadKey((k) => k + 1)} loading={loading} leftIcon={<RefreshCw className="h-4 w-4" />}>
          Refresh
        </Button>
      </div>

      <div className="card overflow-hidden">
        {loading && reports.length === 0 ? (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {[0, 1, 2].map((i) => (
              <div key={i} className="space-y-2 px-5 py-4">
                <Skeleton className="h-3.5 w-44" />
                <Skeleton className="h-3 w-2/3" />
                <Skeleton className="h-8 w-40 rounded-lg" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="p-8 text-center">
            <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>
            <Button className="mt-4" variant="outline" onClick={() => setReloadKey((k) => k + 1)} leftIcon={<RefreshCw className="h-4 w-4" />}>
              Try again
            </Button>
          </div>
        ) : reports.length === 0 ? (
          <EmptyState
            icon={status === 'open' ? CheckCircle2 : Flag}
            title={status === 'open' ? 'No open reports' : 'No reports found'}
            description={
              status === 'open'
                ? 'Nothing needs your attention right now. New user reports will show up here.'
                : status
                  ? `There are no ${status} reports.`
                  : 'No one has reported another user yet.'
            }
          />
        ) : (
          <ul className={cn('divide-y divide-slate-100 dark:divide-slate-800', loading && 'opacity-60')}>
            {reports.map((r) => {
              const busy = updatingId === r._id;
              return (
                <li key={r._id} className="px-4 py-4 sm:px-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={STATUS_TONES[r.status] || 'slate'}>{r.status}</Badge>
                        <span className="text-sm font-bold text-slate-900 dark:text-white">{REASON_LABELS[r.reason] || r.reason}</span>
                        <span className="text-[11px] text-slate-400">Reported {formatRelative(r.createdAt)}</span>
                      </div>
                      <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">
                        <span className="font-semibold">Reported user:</span>{' '}
                        {r.reportedUser ? (
                          <>
                            {r.reportedUser.fullName}{' '}
                            <span className="text-slate-500 dark:text-slate-400">
                              (@{r.reportedUser.username} · {r.reportedUser.email}) ·{' '}
                            </span>
                            <Badge tone={STATUS_TONES[r.reportedUser.accountStatus] || 'slate'}>{r.reportedUser.accountStatus}</Badge>
                          </>
                        ) : (
                          <span className="text-slate-400">Account no longer available</span>
                        )}
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-semibold">Reported by:</span>{' '}
                        {r.reporter ? `${r.reporter.fullName} (@${r.reporter.username} · ${r.reporter.email})` : 'Deleted user'}
                      </p>
                      {r.details && (
                        <blockquote className="mt-2 rounded-xl border-l-4 border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-700 dark:border-slate-600 dark:bg-slate-800/60 dark:text-slate-200">
                          {r.details}
                        </blockquote>
                      )}
                      {r.reviewedAt && (
                        <p className="mt-1.5 text-[11px] text-slate-400">Reviewed {formatRelative(r.reviewedAt)}</p>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      {r.status === 'open' ? (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            loading={busy}
                            onClick={() => void review(r, 'dismissed')}
                            leftIcon={<XCircle className="h-3.5 w-3.5" />}
                          >
                            Dismiss
                          </Button>
                          <Button
                            size="sm"
                            loading={busy}
                            onClick={() => void review(r, 'resolved')}
                            leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                          >
                            Resolve
                          </Button>
                        </>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                          {r.status === 'resolved' ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <XCircle className="h-4 w-4 text-slate-400" />}
                          {r.status === 'resolved' ? 'Resolved' : 'Dismissed'}
                        </span>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {!error && (reports.length > 0 || pagination.total > 0) && (
          <Pagination
            pagination={pagination}
            onPageChange={setPage}
            disabled={loading}
            label={`${pagination.total} report${pagination.total === 1 ? '' : 's'}`}
          />
        )}
      </div>
    </div>
  );
}

/* ───────────────────────── Shared pagination ───────────────────────── */

function Pagination({
  pagination,
  onPageChange,
  disabled,
  label,
}: {
  pagination: Pagination;
  onPageChange: (page: number) => void;
  disabled?: boolean;
  label?: string;
}) {
  const { page, pages, total } = pagination;
  const summary = useMemo(() => {
    if (pages <= 1) return label || `${total} item${total === 1 ? '' : 's'}`;
    return `${label || `${total} item${total === 1 ? '' : 's'}`} · Page ${page} of ${pages}`;
  }, [label, page, pages, total]);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 dark:border-slate-800 sm:px-5">
      <p className="text-xs text-slate-500 dark:text-slate-400">{summary}</p>
      <div className="flex items-center gap-1.5">
        <Button size="sm" variant="outline" disabled={disabled || page <= 1} onClick={() => onPageChange(page - 1)}>
          Previous
        </Button>
        <Button size="sm" variant="outline" disabled={disabled || page >= pages} onClick={() => onPageChange(page + 1)}>
          Next
        </Button>
      </div>
    </div>
  );
}
