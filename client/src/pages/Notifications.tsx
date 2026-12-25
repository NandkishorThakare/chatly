import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, BellOff, Check, CheckCheck, MessageSquare, Trash2, Users } from 'lucide-react';
import { cn, formatRelative } from '../lib/utils';
import type { AppNotification } from '../types';
import { useChat } from '../context/ChatContext';
import { useToast } from '../context/ToastContext';
import { Button, EmptyState, Skeleton } from '../components/ui';
import { PageHeader } from './AppLayout';

const TYPE_META: Record<AppNotification['type'], { icon: typeof Bell; tone: string }> = {
  message: { icon: MessageSquare, tone: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300' },
  group: { icon: Users, tone: 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300' },
  mention: { icon: Bell, tone: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300' },
  system: { icon: Bell, tone: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300' },
};

export default function Notifications() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const {
    notifications,
    unreadNotifications,
    refreshNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
  } = useChat();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [loading, setLoading] = useState(true);
  const [markingAll, setMarkingAll] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      await refreshNotifications();
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [refreshNotifications]);

  const visible = useMemo(
    () => (filter === 'unread' ? notifications.filter((n) => !n.isRead) : notifications),
    [notifications, filter]
  );

  const open = async (n: AppNotification) => {
    if (!n.isRead) {
      setBusyId(n._id);
      await markNotificationRead(n._id);
      setBusyId(null);
    }
    if (n.conversationId) navigate(`/app/c/${n.conversationId}`);
  };

  const markAll = async () => {
    setMarkingAll(true);
    await markAllNotificationsRead();
    setMarkingAll(false);
    toast('All notifications marked as read', 'success');
  };

  const remove = async (n: AppNotification) => {
    setBusyId(n._id);
    await deleteNotification(n._id);
    setBusyId(null);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader
        title="Notifications"
        subtitle={unreadNotifications > 0 ? `${unreadNotifications} unread notification${unreadNotifications === 1 ? '' : 's'}` : "You're all caught up"}
        actions={
          <Button size="sm" variant="outline" onClick={() => void markAll()} loading={markingAll} disabled={unreadNotifications === 0} leftIcon={<CheckCheck className="h-4 w-4" />}>
            Mark all read
          </Button>
        }
      />

      <div className="flex-1 overflow-y-auto p-4 scrollbar-thin sm:p-6">
        <div className="mx-auto w-full max-w-3xl space-y-4">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80" role="tablist" aria-label="Notification filters">
            {(['all', 'unread'] as const).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={filter === key}
                onClick={() => setFilter(key)}
                className={cn(
                  'rounded-lg px-4 py-2 text-sm font-semibold capitalize transition',
                  filter === key ? 'bg-white text-indigo-600 shadow-sm dark:bg-slate-900 dark:text-indigo-300' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                )}
              >
                {key}
                {key === 'unread' && unreadNotifications > 0 ? ` (${unreadNotifications})` : ''}
              </button>
            ))}
          </div>

          <div className="card overflow-hidden">
            {loading && notifications.length === 0 ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="flex items-start gap-3 px-4 py-4">
                    <Skeleton className="h-10 w-10 rounded-xl" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-3.5 w-40" />
                      <Skeleton className="h-3 w-full max-w-sm" />
                    </div>
                  </div>
                ))}
              </div>
            ) : visible.length === 0 ? (
              <EmptyState
                icon={filter === 'unread' && notifications.length > 0 ? BellOff : Bell}
                title={filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
                description={
                  filter === 'unread'
                    ? 'You have read everything. Switch to “All” to see your notification history.'
                    : "When someone messages you while you're offline or adds you to a group, you'll see it here. You can control notifications in Settings."
                }
              />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {visible.map((n) => {
                  const meta = TYPE_META[n.type] || TYPE_META.system;
                  const Icon = meta.icon;
                  const busy = busyId === n._id;
                  return (
                    <li key={n._id} className={cn('flex items-start gap-3 px-4 py-3.5 transition', !n.isRead && 'bg-indigo-50/40 dark:bg-indigo-500/[0.06]')}>
                      <button
                        type="button"
                        onClick={() => void open(n)}
                        className="flex min-w-0 flex-1 items-start gap-3 text-left"
                      >
                        <span className={cn('mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', meta.tone)}>
                          <Icon className="h-5 w-5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-start justify-between gap-2">
                            <span className={cn('min-w-0 break-words text-sm', n.isRead ? 'font-medium text-slate-700 dark:text-slate-200' : 'font-bold text-slate-900 dark:text-white')}>
                              {n.title}
                            </span>
                            {!n.isRead && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-indigo-500" aria-label="Unread" />}
                          </span>
                          <span className="mt-0.5 block break-words text-sm leading-relaxed text-slate-500 dark:text-slate-400">{n.message}</span>
                          <span className="mt-1 block text-[11px] font-medium text-slate-400">{formatRelative(n.createdAt)}</span>
                        </span>
                      </button>
                      <div className="flex shrink-0 flex-col gap-1 sm:flex-row">
                        {!n.isRead ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void markNotificationRead(n._id)}
                            title="Mark as read"
                            aria-label={`Mark notification "${n.title}" as read`}
                            className="icon-btn h-9 w-9 disabled:opacity-40"
                          >
                            <Check className="h-4 w-4" />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void remove(n)}
                          title="Delete notification"
                          aria-label={`Delete notification "${n.title}"`}
                          className="icon-btn h-9 w-9 text-rose-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 dark:hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
