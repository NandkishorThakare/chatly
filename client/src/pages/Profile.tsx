import { Link, useNavigate } from 'react-router-dom';
import {
  AtSign,
  Bell,
  CalendarDays,
  CheckCircle2,
  Mail,
  Pencil,
  Settings as SettingsIcon,
  ShieldCheck,
  UserRound,
  Users,
} from 'lucide-react';
import { formatMemberSince } from '../lib/utils';
import { useAuth } from '../context/AuthContext';
import { Avatar, Badge, Button } from '../components/ui';
import { PageHeader } from './AppLayout';

export default function Profile() {
  const { user } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;

  const initials = user.fullName
    ?.split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader
        title="Profile"
        subtitle="How you appear to other people on Chatly"
        actions={
          <Button size="sm" onClick={() => navigate('/app/settings')} leftIcon={<Pencil className="h-4 w-4" />}>
            Edit profile
          </Button>
        }
      />

      <div className="flex-1 overflow-y-auto p-4 scrollbar-thin sm:p-6">
        <div className="mx-auto w-full max-w-3xl space-y-4">
          {/* Header card */}
          <section className="card relative overflow-hidden">
            <div className="h-24 bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500" aria-hidden="true" />
            <div className="px-5 pb-5 sm:px-6">
              <div className="-mt-12 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="flex items-end gap-4">
                  <div className="rounded-full ring-4 ring-white dark:ring-slate-900">
                    <Avatar user={user} size="xl" online showStatus />
                  </div>
                  <div className="pb-1">
                    <h2 className="flex flex-wrap items-center gap-2 text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                      {user.fullName}
                      {user.role === 'admin' && (
                        <Badge tone="indigo">
                          <ShieldCheck className="h-3 w-3" /> Admin
                        </Badge>
                      )}
                    </h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400">@{user.username}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link to="/app/settings">
                    <Button variant="outline" size="sm" leftIcon={<SettingsIcon className="h-4 w-4" />}>
                      Settings
                    </Button>
                  </Link>
                  {user.role === 'admin' && (
                    <Link to="/app/admin">
                      <Button variant="secondary" size="sm" leftIcon={<ShieldCheck className="h-4 w-4" />}>
                        Admin panel
                      </Button>
                    </Link>
                  )}
                </div>
              </div>

              <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {user.bio || 'No bio yet. Add a short bio in Settings so people know a little about you.'}
              </p>
            </div>
          </section>

          {/* Details */}
          <section className="card divide-y divide-slate-100 dark:divide-slate-800">
            <Row icon={<UserRound className="h-4 w-4" />} label="Full name" value={user.fullName} />
            <Row icon={<AtSign className="h-4 w-4" />} label="Username" value={`@${user.username}`} />
            <Row
              icon={<Mail className="h-4 w-4" />}
              label="Email address"
              value={
                <span className="flex flex-wrap items-center justify-end gap-2">
                  <span className="break-all">{user.email || '—'}</span>
                  {user.emailVerified ? (
                    <Badge tone="emerald">
                      <CheckCircle2 className="h-3 w-3" /> Verified
                    </Badge>
                  ) : (
                    <Link to="/verify-email" className="text-xs font-semibold text-amber-600 hover:underline dark:text-amber-300">
                      Verify email
                    </Link>
                  )}
                </span>
              }
            />
            <Row
              icon={<CalendarDays className="h-4 w-4" />}
              label="Member since"
              value={user.createdAt ? formatMemberSince(user.createdAt) : '—'}
            />
            <Row
              icon={<span className="text-xs font-bold" aria-hidden="true">{initials || '#'}</span>}
              label="Account status"
              value={<Badge tone="emerald">{user.accountStatus === 'active' ? 'Active' : user.accountStatus || 'Active'}</Badge>}
            />
          </section>

          {!user.emailVerified && (
            <section className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm dark:border-amber-500/30 dark:bg-amber-500/10">
              <p className="font-semibold text-amber-800 dark:text-amber-200">Your email address isn&apos;t verified yet</p>
              <p className="mt-0.5 text-xs leading-relaxed text-amber-700 dark:text-amber-200/80">
                Verifying your email helps secure your account and makes account recovery possible.
              </p>
              <Link to="/verify-email" className="mt-2 inline-block text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-300">
                Verify your email →
              </Link>
            </section>
          )}

          {/* Quick links */}
          <section className="grid gap-3 sm:grid-cols-3">
            <QuickLink to="/app/contacts" icon={<Users className="h-5 w-5" />} title="Contacts" text="Manage people you chat with" />
            <QuickLink to="/app/notifications" icon={<Bell className="h-5 w-5" />} title="Notifications" text="See your notification history" />
            <QuickLink to="/app/settings" icon={<SettingsIcon className="h-5 w-5" />} title="Settings" text="Profile, privacy, theme & more" />
          </section>
        </div>
      </div>
    </div>
  );
}

function Row({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5 sm:px-5">
      <span className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 dark:text-slate-400">
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300">
          {icon}
        </span>
        {label}
      </span>
      <span className="ml-auto max-w-full text-right text-sm font-semibold text-slate-800 dark:text-slate-100">{value}</span>
    </div>
  );
}

function QuickLink({ to, icon, title, text }: { to: string; icon: React.ReactNode; title: string; text: string }) {
  return (
    <Link
      to={to}
      className="card flex items-start gap-3 p-4 transition hover:-translate-y-0.5 hover:shadow-md"
    >
      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-bold text-slate-900 dark:text-white">{title}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-slate-500 dark:text-slate-400">{text}</span>
      </span>
    </Link>
  );
}
