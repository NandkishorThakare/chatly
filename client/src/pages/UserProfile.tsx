import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Ban,
  CalendarDays,
  Flag,
  MessageSquarePlus,
  ShieldAlert,
  UserMinus,
  UserPlus,
  UserRound,
} from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import { formatLastSeen, formatMemberSince } from '../lib/utils';
import type { UserSummary } from '../types';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';
import { Avatar, Badge, Button, EmptyState, PageLoader } from '../components/ui';
import { ReportModal } from '../components/chat/ReportModal';

export default function UserProfile() {
  const { userId = '' } = useParams();
  const navigate = useNavigate();
  const { user: me } = useAuth();
  const { upsertConversation } = useChat();
  const { presence } = useSocket();
  const { toast } = useToast();

  const [profile, setProfile] = useState<UserSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  const isSelf = userId === me?._id;

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/users/${userId}`);
      setProfile(data.user);
    } catch (err) {
      setProfile(null);
      setError(getErrorMessage(err, 'Could not load this profile'));
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (isSelf) {
      navigate('/app/profile', { replace: true });
      return;
    }
    void load();
  }, [userId, isSelf, navigate, load]);

  const startChat = async () => {
    if (!profile) return;
    setBusy('chat');
    try {
      const { data } = await api.post('/conversations', { isGroup: false, userId: profile._id });
      if (data?.conversation) {
        upsertConversation(data.conversation);
        navigate(`/app/c/${data.conversation._id}`);
      }
    } catch (err) {
      toast(getErrorMessage(err, 'Could not start a conversation'), 'error');
    } finally {
      setBusy(null);
    }
  };

  const toggleContact = async () => {
    if (!profile) return;
    setBusy('contact');
    try {
      if (profile.isContact) {
        await api.delete(`/contacts/${profile._id}`);
        setProfile({ ...profile, isContact: false });
        toast(`${profile.fullName} removed from contacts`, 'success');
      } else {
        await api.post('/contacts', { contactId: profile._id });
        setProfile({ ...profile, isContact: true });
        toast(`${profile.fullName} added to contacts`, 'success');
      }
    } catch (err) {
      toast(getErrorMessage(err, 'Could not update contacts'), 'error');
    } finally {
      setBusy(null);
    }
  };

  const toggleBlock = async () => {
    if (!profile) return;
    setBusy('block');
    try {
      if (profile.isBlockedByMe) {
        await api.delete(`/users/${profile._id}/block`);
        setProfile({ ...profile, isBlockedByMe: false });
        toast(`${profile.fullName} has been unblocked`, 'success');
      } else {
        await api.post(`/users/${profile._id}/block`);
        setProfile({ ...profile, isBlockedByMe: true, isContact: false });
        toast(`${profile.fullName} has been blocked`, 'success');
      }
    } catch (err) {
      toast(getErrorMessage(err, 'Could not update block status'), 'error');
    } finally {
      setBusy(null);
    }
  };

  if (loading) return <PageLoader label="Loading profile…" />;

  if (!profile) {
    return (
      <div className="flex h-full items-center justify-center">
        <EmptyState
          icon={UserRound}
          title="Profile unavailable"
          description={error || 'This user may have deleted their account or changed their username.'}
          action={
            <Button onClick={() => navigate('/app/contacts')} leftIcon={<ArrowLeft className="h-4 w-4" />}>
              Back to contacts
            </Button>
          }
        />
      </div>
    );
  }

  const live = presence[profile._id];
  const online = live?.online ?? profile.status === 'online';
  const lastSeen = live?.lastSeen ?? profile.lastSeen;
  const blockedByMe = Boolean(profile.isBlockedByMe);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex items-center gap-2 border-b border-slate-200 bg-white/90 px-3 py-2.5 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90 sm:px-6">
        <button type="button" onClick={() => navigate(-1)} aria-label="Go back" className="icon-btn -ml-1">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-lg">Profile</h1>
      </header>

      <div className="flex-1 overflow-y-auto p-4 scrollbar-thin sm:p-6">
        <div className="mx-auto w-full max-w-2xl space-y-4">
          <section className="card relative overflow-hidden">
            <div className="h-24 bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500" aria-hidden="true" />
            <div className="px-5 pb-5 sm:px-6">
              <div className="-mt-12 flex flex-col items-start gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div className="flex items-end gap-4">
                  <div className="rounded-full ring-4 ring-white dark:ring-slate-900">
                    <Avatar user={profile} size="xl" online={online} showStatus />
                  </div>
                  <div className="pb-1">
                    <h2 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">{profile.fullName}</h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400">@{profile.username}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <span className={online ? 'badge bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' : 'badge bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}>
                    <span className={`h-1.5 w-1.5 rounded-full ${online ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                    {online ? 'Online' : lastSeen ? formatLastSeen(lastSeen) : 'Offline'}
                  </span>
                  {profile.isContact && <Badge tone="indigo">Contact</Badge>}
                  {blockedByMe && (
                    <Badge tone="rose">
                      <Ban className="h-3 w-3" /> Blocked
                    </Badge>
                  )}
                </div>
              </div>

              <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {profile.bio || 'This user hasn’t written a bio yet.'}
              </p>

              {profile.createdAt && (
                <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-slate-400">
                  <CalendarDays className="h-3.5 w-3.5" /> Joined {formatMemberSince(profile.createdAt)}
                </p>
              )}
            </div>
          </section>

          {blockedByMe && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <p>You blocked this user. Neither of you can send messages until you unblock them.</p>
            </div>
          )}

          <section className="card space-y-2.5 p-4 sm:p-5">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
              <Button onClick={() => void startChat()} loading={busy === 'chat'} disabled={blockedByMe} leftIcon={<MessageSquarePlus className="h-4 w-4" />} className="sm:flex-1">
                Message
              </Button>
              <Button
                variant="outline"
                onClick={() => void toggleContact()}
                loading={busy === 'contact'}
                disabled={blockedByMe}
                leftIcon={profile.isContact ? <UserMinus className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
              >
                {profile.isContact ? 'Remove contact' : 'Add contact'}
              </Button>
              <Button
                variant={blockedByMe ? 'secondary' : 'outline'}
                onClick={() => void toggleBlock()}
                loading={busy === 'block'}
                leftIcon={blockedByMe ? <UserRound className="h-4 w-4" /> : <Ban className="h-4 w-4" />}
              >
                {blockedByMe ? 'Unblock' : 'Block'}
              </Button>
              <Button variant="danger-outline" onClick={() => setReportOpen(true)} leftIcon={<Flag className="h-4 w-4" />}>
                Report
              </Button>
            </div>
            {blockedByMe && (
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Tip: use Unblock above if you want to message {profile.fullName.split(' ')[0]} again.
              </p>
            )}
          </section>
        </div>
      </div>

      <ReportModal open={reportOpen} reportedUser={profile} onClose={() => setReportOpen(false)} />
    </div>
  );
}
