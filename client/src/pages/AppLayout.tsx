import { type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  LogOut,
  MessageSquareText,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  UserRound,
  Users,
} from 'lucide-react';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { useTheme } from '../context/ThemeContext';
import { Avatar } from '../components/ui';
import { ConversationList } from '../components/chat/ConversationList';

const PAGE_TITLES: Record<string, string> = {
  '/app/contacts': 'Contacts',
  '/app/notifications': 'Notifications',
  '/app/profile': 'Profile',
  '/app/settings': 'Settings',
  '/app/admin': 'Admin dashboard',
};

export default function AppLayout() {
  const { user, signOut, setUser } = useAuth();
  const { unreadNotifications, unreadTotal } = useChat();
  const { resolved, setTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const isConversation = location.pathname.startsWith('/app/c/');
  const isAdmin = user?.role === 'admin';

  const handleLogout = async () => {
    await signOut();
    navigate('/', { replace: true });
  };

  const handleToggleTheme = async () => {
    const nextTheme = resolved === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    if (!user) return;
    // Persist to the account so the choice survives reloads and syncs across devices.
    if (user.settings) setUser({ ...user, settings: { ...user.settings, theme: nextTheme } });
    try {
      const { data } = await api.patch('/users/me/settings', { theme: nextTheme });
      if (data?.user) setUser(data.user);
    } catch {
      /* the local theme is still applied and stored in localStorage */
    }
  };

  const mobileNavItems: { to: string; label: string; icon: typeof Bell; badge?: number; end?: boolean }[] = [
    { to: '/app', label: 'Chats', icon: MessageSquareText, badge: unreadTotal, end: true },
    { to: '/app/contacts', label: 'Contacts', icon: Users },
    { to: '/app/notifications', label: 'Alerts', icon: Bell, badge: unreadNotifications },
    { to: '/app/profile', label: 'Profile', icon: UserRound },
    { to: '/app/settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="flex h-full min-h-0 overflow-hidden bg-slate-50 dark:bg-slate-950">
      {/* Desktop sidebar */}
      <aside className="hidden w-80 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:flex xl:w-[22rem]">
        <div className="flex items-center justify-between px-4 pb-1 pt-4">
          <button type="button" onClick={() => navigate('/app')} className="flex items-center gap-2" aria-label="Chatly home">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-600/25">
              <MessageSquareText className="h-5 w-5" />
            </span>
            <span className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">Chatly</span>
          </button>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void handleToggleTheme()}
              aria-label={resolved === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={resolved === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="icon-btn"
            >
              {resolved === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>
            <button
              type="button"
              onClick={() => navigate('/app/profile')}
              className="rounded-full ring-2 ring-transparent transition hover:ring-indigo-400"
              aria-label="Open your profile"
            >
              <Avatar user={user} size="sm" online showStatus />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1">
          <ConversationList />
        </div>

        <nav className="border-t border-slate-200 p-2.5 dark:border-slate-800" aria-label="Account navigation">
          <div className="grid grid-cols-5 gap-1">
            <SidebarLink to="/app/contacts" label="Contacts" icon={<Users className="h-5 w-5" />} />
            <SidebarLink to="/app/notifications" label="Alerts" icon={<Bell className="h-5 w-5" />} badge={unreadNotifications} />
            <SidebarLink to="/app/profile" label="Profile" icon={<UserRound className="h-5 w-5" />} />
            <SidebarLink to="/app/settings" label="Settings" icon={<Settings className="h-5 w-5" />} />
            {isAdmin ? (
              <SidebarLink to="/app/admin" label="Admin" icon={<ShieldCheck className="h-5 w-5" />} />
            ) : (
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-[11px] font-semibold text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
              >
                <LogOut className="h-5 w-5" />
                Log out
              </button>
            )}
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="mt-1.5 flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
            >
              <LogOut className="h-4 w-4" /> Log out
            </button>
          )}
        </nav>
      </aside>

      {/* Main content */}
      <main className={cn('relative flex min-h-0 min-w-0 flex-1 flex-col', !isConversation && 'pb-[4.25rem] lg:pb-0')}>
        <div className="flex min-h-0 flex-1 flex-col">
          <Outlet />
        </div>
      </main>

      {/* Mobile bottom nav */}
      {!isConversation && (
        <nav
          className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 lg:hidden"
          aria-label="Main navigation"
        >
          <div className="mx-auto grid max-w-lg grid-cols-5">
            {mobileNavItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'relative flex flex-col items-center gap-0.5 py-2 text-[10px] font-semibold transition',
                    isActive ? 'text-indigo-600 dark:text-indigo-300' : 'text-slate-500 dark:text-slate-400'
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span className={cn('relative rounded-lg px-3 py-1 transition', isActive && 'bg-indigo-50 dark:bg-indigo-500/15')}>
                      <item.icon className="h-5 w-5" />
                      {item.badge ? (
                        <span className="absolute -right-1.5 -top-1 inline-flex min-w-[1rem] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold leading-4 text-white">
                          {item.badge > 99 ? '99+' : item.badge}
                        </span>
                      ) : null}
                    </span>
                    {item.label}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}

function SidebarLink({
  to,
  label,
  icon,
  badge,
}: {
  to: string;
  label: string;
  icon: ReactNode;
  badge?: number;
}) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        cn(
          'relative flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-[11px] font-semibold transition',
          isActive
            ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200'
            : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
        )
      }
    >
      {icon}
      {label}
      {badge ? (
        <span className="absolute right-2 top-1.5 inline-flex min-w-[1.1rem] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold leading-4 text-white">
          {badge > 99 ? '99+' : badge}
        </span>
      ) : null}
    </NavLink>
  );
}

/** Shared heading row for secondary pages (contacts, notifications, settings, admin…). */
export function PageHeader({
  title,
  subtitle,
  actions,
  back,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  back?: () => void;
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 py-3.5 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90 sm:px-6">
      <div className="flex min-w-0 items-center gap-2">
        {back && (
          <button type="button" onClick={back} aria-label="Go back" className="icon-btn -ml-1.5 lg:hidden">
            <span aria-hidden="true">←</span>
          </button>
        )}
        <div className="min-w-0">
          <h1 className="truncate text-lg font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-xl">{title}</h1>
          {subtitle && <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400 sm:text-sm">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  );
}

export { PAGE_TITLES };
