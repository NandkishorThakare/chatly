import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Ban,
  Bell,
  Camera,
  CheckCircle2,
  Eye,
  Globe,
  KeyRound,
  LockKeyhole,
  LogOut,
  MailCheck,
  Palette,
  Play,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  UserRound,
} from 'lucide-react';
import { api, getErrorMessage, uploadWithProgress } from '../lib/api';
import { cn, formatMemberSince, playBeep } from '../lib/utils';
import { useAuth } from '../context/AuthContext';
import { useTheme, type Theme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { Avatar, Button, ConfirmDialog, EmptyState, Input, Modal, Switch, Textarea } from '../components/ui';
import { PageHeader } from './AppLayout';

type Tab = 'profile' | 'security' | 'notifications' | 'privacy' | 'appearance' | 'blocked';

const TABS: { key: Tab; label: string; icon: typeof UserRound }[] = [
  { key: 'profile', label: 'Profile', icon: UserRound },
  { key: 'security', label: 'Security', icon: ShieldCheck },
  { key: 'notifications', label: 'Notifications', icon: Bell },
  { key: 'privacy', label: 'Privacy', icon: Eye },
  { key: 'appearance', label: 'Appearance', icon: Palette },
  { key: 'blocked', label: 'Blocked users', icon: Ban },
];

const LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'hi', label: 'हिन्दी (Hindi)' },
  { value: 'es', label: 'Español (Spanish)' },
  { value: 'mr', label: 'मराठी (Marathi)' },
];

export default function Settings() {
  const { user, updateUser, setUser, signOut, refreshMe } = useAuth();
  const { setTheme } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('profile');

  /* ── Profile state ── */
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [username, setUsername] = useState(user?.username || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});
  const [savingProfile, setSavingProfile] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarProgress, setAvatarProgress] = useState(0);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [resending, setResending] = useState(false);
  const [devVerifyUrl, setDevVerifyUrl] = useState('');

  /* ── Password state ── */
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({});
  const [changingPassword, setChangingPassword] = useState(false);

  /* ── Delete account state ── */
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  /* ── Blocked users ── */
  const [blocked, setBlocked] = useState<{ _id: string; fullName: string; username: string; profilePicture?: string }[]>([]);
  const [blockedLoading, setBlockedLoading] = useState(false);
  const [unblockingId, setUnblockingId] = useState<string | null>(null);

  /* ── Settings toggles ── */
  const [savingKey, setSavingKey] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setFullName(user.fullName || '');
    setUsername(user.username || '');
    setBio(user.bio || '');
  }, [user?._id]); // eslint-disable-line react-hooks/exhaustive-deps

  const notifications = user?.settings?.notifications || { messages: true, groups: true, sound: true, browserPush: false };
  const privacy = user?.settings?.privacy || { showOnlineStatus: true, showLastSeen: true, readReceipts: true, allowSearchByEmail: true };
  const theme = user?.settings?.theme || 'light';
  const language = user?.settings?.language || 'en';

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault();
    const errs: Record<string, string> = {};
    if (fullName.trim().length < 2) errs.fullName = 'Full name must be at least 2 characters.';
    if (!/^[a-z0-9_.]{3,24}$/i.test(username.trim())) errs.username = 'Username must be 3–24 characters: letters, numbers, dots and underscores.';
    if (bio.length > 200) errs.bio = 'Bio must be at most 200 characters.';
    setProfileErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setSavingProfile(true);
    try {
      const { data } = await api.patch('/users/me', {
        fullName: fullName.trim(),
        username: username.trim().toLowerCase(),
        bio: bio.trim(),
      });
      if (data?.user) setUser(data.user);
      toast('Profile updated successfully', 'success');
    } catch (err) {
      toast(getErrorMessage(err, 'Could not update your profile'), 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatar = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast('Please choose an image file for your profile picture.', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast('Profile pictures must be 5 MB or smaller.', 'error');
      return;
    }
    setAvatarUploading(true);
    setAvatarProgress(0);
    try {
      const { data } = await api.post('/users/me/avatar', (() => {
        const form = new FormData();
        form.append('file', file);
        return form;
      })(), {
        timeout: 60000,
        onUploadProgress: (event) => {
          const total = event.total || file.size;
          if (total > 0) setAvatarProgress(Math.min(99, Math.round((event.loaded / total) * 100)));
        },
      });
      if (data?.user) setUser(data.user);
      toast('Profile picture updated', 'success');
    } catch (err) {
      toast(getErrorMessage(err, 'Could not upload your profile picture'), 'error');
    } finally {
      setAvatarUploading(false);
      setAvatarProgress(0);
    }
  };

  const removeAvatar = async () => {
    try {
      const { data } = await api.patch('/users/me', { profilePicture: '' });
      if (data?.user) setUser(data.user);
      toast('Profile picture removed', 'success');
    } catch (err) {
      toast(getErrorMessage(err, 'Could not remove your profile picture'), 'error');
    }
  };

  const resendVerification = async () => {
    setResending(true);
    setDevVerifyUrl('');
    try {
      const { data } = await api.post('/auth/resend-verification');
      setDevVerifyUrl(data.devLinks?.verificationUrl || '');
      toast(data.message || 'Verification email sent', 'success');
      void refreshMe();
    } catch (err) {
      toast(getErrorMessage(err, 'Could not resend the verification email'), 'error');
    } finally {
      setResending(false);
    }
  };

  const changePassword = async (event: FormEvent) => {
    event.preventDefault();
    const errs: Record<string, string> = {};
    if (!currentPassword) errs.currentPassword = 'Enter your current password.';
    if (newPassword.length < 8) errs.newPassword = 'New password must be at least 8 characters.';
    else if (!/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) errs.newPassword = 'New password must include at least one letter and one number.';
    if (confirmPassword !== newPassword) errs.confirmPassword = 'Passwords do not match.';
    setPasswordErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setChangingPassword(true);
    try {
      const { data } = await api.patch('/users/me/password', { currentPassword, newPassword, confirmPassword });
      toast(data.message || 'Password changed successfully', 'success');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      toast(getErrorMessage(err, 'Could not change your password'), 'error');
    } finally {
      setChangingPassword(false);
    }
  };

  const confirmDeleteAccount = async () => {
    if (!deletePassword) {
      setDeleteError('Enter your password to confirm.');
      return;
    }
    setDeleting(true);
    setDeleteError('');
    try {
      await api.delete('/users/me', { data: { password: deletePassword } });
      toast('Your account has been deleted.', 'success');
      await signOut({ silent: true });
      navigate('/', { replace: true });
    } catch (err) {
      setDeleteError(getErrorMessage(err, 'Could not delete your account'));
    } finally {
      setDeleting(false);
    }
  };

  const patchSettings = useCallback(
    async (body: Record<string, unknown>, key: string, successMessage?: string) => {
      setSavingKey(key);
      try {
        const { data } = await api.patch('/users/me/settings', body);
        if (data?.user) {
          if (body.theme) setTheme(data.user.settings?.theme || (body.theme as Theme));
          setUser(data.user);
        }
        if (successMessage) toast(successMessage, 'success');
        return true;
      } catch (err) {
        toast(getErrorMessage(err, 'Could not save your settings'), 'error');
        void refreshMe();
        return false;
      } finally {
        setSavingKey(null);
      }
    },
    [refreshMe, setTheme, setUser, toast]
  );

  const updateNotification = async (key: keyof typeof notifications, value: boolean) => {
    if (key === 'browserPush' && value) {
      if (typeof window === 'undefined' || !('Notification' in window)) {
        toast('Browser notifications are not supported in this browser.', 'error');
        return;
      }
      if (window.Notification.permission === 'denied') {
        toast('Browser notifications are blocked. Allow them in your browser site settings first.', 'error');
        return;
      }
      if (window.Notification.permission === 'default') {
        try {
          const result = await window.Notification.requestPermission();
          if (result !== 'granted') {
            toast('Permission was not granted, so browser notifications remain off.', 'info');
            return;
          }
        } catch {
          toast('Could not request browser notification permission.', 'error');
          return;
        }
      }
    }
    await patchSettings({ notifications: { [key]: value } }, `notif-${key}`, value ? 'Notification preference enabled' : 'Notification preference disabled');
  };

  const updatePrivacy = async (key: keyof typeof privacy, value: boolean) => {
    await patchSettings({ privacy: { [key]: value } }, `privacy-${key}`, 'Privacy preference updated');
  };

  const chooseTheme = async (next: Theme) => {
    setTheme(next);
    await patchSettings({ theme: next }, 'theme');
  };

  const chooseLanguage = async (next: string) => {
    await patchSettings({ language: next }, 'language', 'Language preference updated');
  };

  const loadBlocked = useCallback(async () => {
    setBlockedLoading(true);
    try {
      const { data } = await api.get('/users/blocked');
      setBlocked(data.users || []);
    } catch (err) {
      toast(getErrorMessage(err, 'Could not load blocked users'), 'error');
    } finally {
      setBlockedLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (tab === 'blocked') void loadBlocked();
  }, [tab, loadBlocked]);

  const unblock = async (person: { _id: string; fullName: string }) => {
    setUnblockingId(person._id);
    try {
      await api.delete(`/users/${person._id}/block`);
      setBlocked((prev) => prev.filter((u) => u._id !== person._id));
      toast(`${person.fullName} has been unblocked`, 'success');
    } catch (err) {
      toast(getErrorMessage(err, 'Could not unblock this user'), 'error');
    } finally {
      setUnblockingId(null);
    }
  };

  if (!user) return null;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader title="Settings" subtitle="Manage your profile, security, notifications and preferences" />

      <div className="flex-1 overflow-y-auto p-4 scrollbar-thin sm:p-6">
        <div className="mx-auto w-full max-w-4xl">
          {/* Tabs */}
          <div className="no-scrollbar -mx-1 mb-4 flex gap-1.5 overflow-x-auto rounded-2xl bg-slate-100 p-1.5 dark:bg-slate-800/70" role="tablist" aria-label="Settings sections">
            {TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => setTab(t.key)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition',
                  tab === t.key
                    ? 'bg-white text-indigo-600 shadow-sm dark:bg-slate-900 dark:text-indigo-300'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                )}
              >
                <t.icon className="h-4 w-4" /> {t.label}
              </button>
            ))}
          </div>

          {/* PROFILE */}
          {tab === 'profile' && (
            <div className="space-y-4">
              <section className="card p-5 sm:p-6">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Profile picture</h2>
                <div className="mt-4 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
                  <div className="relative">
                    <Avatar user={user} size="xl" />
                    {avatarUploading && (
                      <span className="absolute inset-0 flex items-center justify-center rounded-full bg-slate-900/60 text-xs font-bold text-white">
                        {avatarProgress}%
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={(e) => {
                        void handleAvatar(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                    <Button variant="outline" onClick={() => avatarInputRef.current?.click()} loading={avatarUploading} leftIcon={<Camera className="h-4 w-4" />}>
                      Upload photo
                    </Button>
                    {user.profilePicture && (
                      <Button variant="ghost" onClick={() => void removeAvatar()} disabled={avatarUploading}>
                        Remove
                      </Button>
                    )}
                  </div>
                </div>
                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">JPG, PNG, WEBP or GIF up to 5 MB.</p>
                {avatarUploading && (
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div className="h-full rounded-full bg-indigo-600 transition-all" style={{ width: `${avatarProgress}%` }} />
                  </div>
                )}
              </section>

              <section className="card p-5 sm:p-6">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Profile details</h2>
                <form onSubmit={saveProfile} className="mt-4 space-y-4" noValidate>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input
                      label="Full name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      error={profileErrors.fullName}
                      maxLength={80}
                      leftIcon={<UserRound className="h-4 w-4" />}
                      required
                    />
                    <Input
                      label="Username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value.toLowerCase())}
                      error={profileErrors.username}
                      maxLength={24}
                      leftIcon={<span className="text-sm font-semibold">@</span>}
                      required
                    />
                  </div>
                  <Textarea
                    label="Bio"
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    error={profileErrors.bio}
                    hint={`${bio.length}/200 characters`}
                    maxLength={200}
                    rows={3}
                    placeholder="Tell people a little about yourself…"
                  />
                  <div className="flex justify-end">
                    <Button type="submit" loading={savingProfile} leftIcon={<Save className="h-4 w-4" />}>
                      Save changes
                    </Button>
                  </div>
                </form>
              </section>

              <section className="card p-5 sm:p-6">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Email address</h2>
                <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
                      <MailCheck className="h-4 w-4 text-slate-400" />
                      <span className="break-all">{user.email}</span>
                      {user.emailVerified ? (
                        <span className="badge bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" /> Verified
                        </span>
                      ) : (
                        <span className="badge bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">Not verified</span>
                      )}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {user.emailVerified
                        ? 'Your email address is verified.'
                        : 'Verify your email to secure your account and enable account recovery.'}
                    </p>
                  </div>
                  {!user.emailVerified && (
                    <Button variant="outline" onClick={() => void resendVerification()} loading={resending} leftIcon={<RefreshCw className="h-4 w-4" />}>
                      Resend verification
                    </Button>
                  )}
                </div>
                {devVerifyUrl && (
                  <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs dark:border-amber-500/30 dark:bg-amber-500/10">
                    <p className="font-semibold text-amber-800 dark:text-amber-200">Development mode — email delivery isn’t configured</p>
                    <a href={devVerifyUrl} className="mt-1 inline-block break-all font-semibold text-indigo-600 underline dark:text-indigo-300">
                      {devVerifyUrl}
                    </a>
                  </div>
                )}
              </section>

              <section className="card flex flex-wrap items-center justify-between gap-3 p-5 text-sm sm:p-6">
                <div>
                  <p className="font-semibold text-slate-800 dark:text-slate-100">Member since</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{user.createdAt ? formatMemberSince(user.createdAt) : '—'} · @{user.username}</p>
                </div>
                <Button variant="outline" onClick={() => void signOut().then(() => navigate('/'))} leftIcon={<LogOut className="h-4 w-4" />}>
                  Log out
                </Button>
              </section>
            </div>
          )}

          {/* SECURITY */}
          {tab === 'security' && (
            <div className="space-y-4">
              <section className="card p-5 sm:p-6">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                  <KeyRound className="h-4 w-4 text-indigo-500" /> Change password
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Choose a strong password you don’t use elsewhere. Changing it signs out all your other devices.
                </p>
                <form onSubmit={changePassword} className="mt-4 space-y-4" noValidate>
                  <Input
                    label="Current password"
                    type="password"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    error={passwordErrors.currentPassword}
                    leftIcon={<LockKeyhole className="h-4 w-4" />}
                    required
                  />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input
                      label="New password"
                      type="password"
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      error={passwordErrors.newPassword}
                      hint={!passwordErrors.newPassword ? 'At least 8 characters with a letter and a number.' : undefined}
                      leftIcon={<LockKeyhole className="h-4 w-4" />}
                      required
                    />
                    <Input
                      label="Confirm new password"
                      type="password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      error={passwordErrors.confirmPassword}
                      leftIcon={<LockKeyhole className="h-4 w-4" />}
                      required
                    />
                  </div>
                  <div className="flex justify-end">
                    <Button type="submit" loading={changingPassword} leftIcon={<KeyRound className="h-4 w-4" />}>
                      Update password
                    </Button>
                  </div>
                </form>
              </section>

              <section className="rounded-2xl border border-rose-200 bg-white p-5 dark:border-rose-500/30 dark:bg-slate-900 sm:p-6">
                <h2 className="flex items-center gap-2 text-base font-bold text-rose-700 dark:text-rose-300">
                  <Trash2 className="h-4 w-4" /> Delete account
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  Deleting your account permanently anonymizes your profile, removes your contacts and signs you out everywhere. This
                  action cannot be undone.
                </p>
                <Button variant="danger" className="mt-4" onClick={() => { setDeleteOpen(true); setDeletePassword(''); setDeleteError(''); }} leftIcon={<Trash2 className="h-4 w-4" />}>
                  Delete my account
                </Button>
              </section>
            </div>
          )}

          {/* NOTIFICATIONS */}
          {tab === 'notifications' && (
            <div className="space-y-4">
              <section className="card divide-y divide-slate-100 p-5 dark:divide-slate-800 sm:p-6">
                <div className="pb-4">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">Notification preferences</h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Choose what you want to be notified about. Changes are saved automatically.
                  </p>
                </div>
                <div className="py-4">
                  <Switch
                    checked={notifications.messages}
                    disabled={savingKey === 'notif-messages'}
                    onChange={(v) => void updateNotification('messages', v)}
                    label="Direct message notifications"
                    description="Notify me when someone sends me a direct message while I'm offline."
                  />
                </div>
                <div className="py-4">
                  <Switch
                    checked={notifications.groups}
                    disabled={savingKey === 'notif-groups'}
                    onChange={(v) => void updateNotification('groups', v)}
                    label="Group notifications"
                    description="Notify me about new messages in group chats I'm a member of."
                  />
                </div>
                <div className="py-4">
                  <div className="flex items-start justify-between gap-4">
                    <Switch
                      checked={notifications.sound}
                      disabled={savingKey === 'notif-sound'}
                      onChange={(v) => void updateNotification('sound', v)}
                      label="Notification sound"
                      description="Play a short chime when a notification arrives."
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => playBeep()}
                    className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-300"
                  >
                    <Play className="h-3.5 w-3.5" /> Test sound
                  </button>
                </div>
                <div className="pt-4">
                  <Switch
                    checked={notifications.browserPush}
                    disabled={savingKey === 'notif-browserPush'}
                    onChange={(v) => void updateNotification('browserPush', v)}
                    label="Browser notifications"
                    description="Show desktop notifications when Chatly is open in a tab (requires browser permission)."
                  />
                  {'Notification' in window && window.Notification.permission === 'denied' && (
                    <p className="mt-2 text-xs font-medium text-amber-600 dark:text-amber-300">
                      Browser notifications are currently blocked in your browser settings.
                    </p>
                  )}
                </div>
              </section>
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                You can also mute individual conversations from the chat header or conversation details.
              </p>
            </div>
          )}

          {/* PRIVACY */}
          {tab === 'privacy' && (
            <div className="space-y-4">
              <section className="card divide-y divide-slate-100 p-5 dark:divide-slate-800 sm:p-6">
                <div className="pb-4">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">Privacy controls</h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Control what other people can see about you.</p>
                </div>
                <div className="py-4">
                  <Switch
                    checked={privacy.showOnlineStatus}
                    disabled={savingKey === 'privacy-showOnlineStatus'}
                    onChange={(v) => void updatePrivacy('showOnlineStatus', v)}
                    label="Show my online status"
                    description="When off, other people always see you as offline."
                  />
                </div>
                <div className="py-4">
                  <Switch
                    checked={privacy.showLastSeen}
                    disabled={savingKey === 'privacy-showLastSeen'}
                    onChange={(v) => void updatePrivacy('showLastSeen', v)}
                    label="Show my last seen time"
                    description="When off, others can't see the last time you were active."
                  />
                </div>
                <div className="py-4">
                  <Switch
                    checked={privacy.readReceipts}
                    disabled={savingKey === 'privacy-readReceipts'}
                    onChange={(v) => void updatePrivacy('readReceipts', v)}
                    label="Send read receipts"
                    description="When off, people you chat with won't see when you've read their messages. Your unread count still works."
                  />
                </div>
                <div className="pt-4">
                  <Switch
                    checked={privacy.allowSearchByEmail}
                    disabled={savingKey === 'privacy-allowSearchByEmail'}
                    onChange={(v) => void updatePrivacy('allowSearchByEmail', v)}
                    label="Allow search by email"
                    description="Let people find your profile when they search using your email address."
                  />
                </div>
              </section>
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Note: Chatly does not provide end-to-end encryption. Messages are stored on the server so they can be synced across your devices.
              </p>
            </div>
          )}

          {/* APPEARANCE */}
          {tab === 'appearance' && (
            <div className="space-y-4">
              <section className="card p-5 sm:p-6">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Theme</h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Pick how Chatly looks on this device.</p>
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  {[
                    { value: 'light' as Theme, label: 'Light', emoji: '☀️', desc: 'Bright and clean' },
                    { value: 'dark' as Theme, label: 'Dark', emoji: '🌙', desc: 'Easy on the eyes' },
                    { value: 'system' as Theme, label: 'System', emoji: '💻', desc: 'Match your device' },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => void chooseTheme(opt.value)}
                      disabled={savingKey === 'theme'}
                      aria-pressed={theme === opt.value}
                      className={cn(
                        'flex flex-col items-start gap-1 rounded-2xl border-2 p-4 text-left transition disabled:opacity-60',
                        theme === opt.value
                          ? 'border-indigo-500 bg-indigo-50/60 dark:border-indigo-400 dark:bg-indigo-500/10'
                          : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:border-slate-600 dark:hover:bg-slate-800/50'
                      )}
                    >
                      <span className="text-2xl" aria-hidden="true">{opt.emoji}</span>
                      <span className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                        {opt.label}
                        {theme === opt.value && <CheckCircle2 className="h-4 w-4 text-indigo-600 dark:text-indigo-300" />}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">{opt.desc}</span>
                    </button>
                  ))}
                </div>
              </section>

              <section className="card p-5 sm:p-6">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                  <Globe className="h-4 w-4 text-indigo-500" /> Language
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Choose your preferred language for the interface.</p>
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {LANGUAGES.map((lang) => (
                    <button
                      key={lang.value}
                      type="button"
                      disabled={savingKey === 'language'}
                      onClick={() => void chooseLanguage(lang.value)}
                      aria-pressed={language === lang.value}
                      className={cn(
                        'flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-left text-sm font-semibold transition disabled:opacity-60',
                        language === lang.value
                          ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-500/15 dark:text-indigo-200'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800/60'
                      )}
                    >
                      {lang.label}
                      {language === lang.value && <CheckCircle2 className="h-4 w-4 shrink-0" />}
                    </button>
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* BLOCKED */}
          {tab === 'blocked' && (
            <section className="card overflow-hidden">
              <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-800 sm:px-6">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Blocked users</h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Blocked users can’t message you, and you can’t message them until you unblock them.
                </p>
              </div>
              {blockedLoading ? (
                <p className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400">Loading blocked users…</p>
              ) : blocked.length === 0 ? (
                <EmptyState
                  icon={Ban}
                  title="No blocked users"
                  description="People you block will appear here. You can block someone from their profile or from a conversation's details panel."
                />
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {blocked.map((person) => (
                    <li key={person._id} className="flex items-center gap-3 px-5 py-3.5 sm:px-6">
                      <Avatar user={person} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{person.fullName}</p>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">@{person.username}</p>
                      </div>
                      <Button variant="outline" size="sm" onClick={() => void unblock(person)} loading={unblockingId === person._id}>
                        Unblock
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      </div>

      {/* Delete account confirmation */}
      <Modal
        open={deleteOpen}
        onClose={deleting ? () => {} : () => setDeleteOpen(false)}
        title="Delete your account?"
        description="This permanently anonymizes your profile, removes your contacts and signs you out on every device."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleteOpen(false)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void confirmDeleteAccount()} loading={deleting} leftIcon={<Trash2 className="h-4 w-4" />}>
              Delete account
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Enter your password to confirm. This action cannot be undone.
          </p>
          <Input
            label="Password"
            type="password"
            autoComplete="current-password"
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
            error={deleteError}
            leftIcon={<LockKeyhole className="h-4 w-4" />}
            autoFocus
          />
        </div>
      </Modal>
    </div>
  );
}
