import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MessageSquarePlus, Search, UserMinus, UserPlus, Users, X } from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import { cn, formatLastSeen } from '../lib/utils';
import type { UserSummary } from '../types';
import { useChat } from '../context/ChatContext';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';
import { Avatar, Button, ConfirmDialog, EmptyState, Skeleton } from '../components/ui';
import { PageHeader } from './AppLayout';

export default function Contacts() {
  const navigate = useNavigate();
  const { upsertConversation } = useChat();
  const { presence } = useSocket();
  const { toast } = useToast();

  const [tab, setTab] = useState<'contacts' | 'find'>('contacts');
  const [contacts, setContacts] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<UserSummary[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [searchedFor, setSearchedFor] = useState('');
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchSeq = useRef(0);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<UserSummary | null>(null);
  const [removing, setRemoving] = useState(false);

  const loadContacts = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const { data } = await api.get('/contacts');
      setContacts(data.contacts || []);
    } catch (err) {
      setLoadError(getErrorMessage(err, 'Could not load your contacts'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadContacts();
  }, [loadContacts]);

  useEffect(() => {
    if (tab !== 'find') return;
    if (searchTimer.current) clearTimeout(searchTimer.current);
    const q = query.trim();
    const seq = ++searchSeq.current;
    if (q.length < 2) {
      setResults([]);
      setSearching(false);
      setSearchError('');
      setSearchedFor('');
      return;
    }
    setSearching(true);
    setSearchError('');
    searchTimer.current = setTimeout(async () => {
      try {
        const { data } = await api.get('/users/search', { params: { q, limit: 25 } });
        if (seq !== searchSeq.current) return;
        setResults(data.users || []);
        setSearchedFor(q);
      } catch (err) {
        if (seq !== searchSeq.current) return;
        setResults([]);
        setSearchError(getErrorMessage(err, 'Could not search for people'));
      } finally {
        if (seq === searchSeq.current) setSearching(false);
      }
    }, 320);
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
  }, [query, tab]);

  const isContact = (userId: string) => contacts.some((c) => c._id === userId);

  const startChat = async (person: UserSummary) => {
    setBusyId(person._id);
    try {
      const { data } = await api.post('/conversations', { isGroup: false, userId: person._id });
      if (data?.conversation) {
        upsertConversation(data.conversation);
        navigate(`/app/c/${data.conversation._id}`);
      }
    } catch (err) {
      toast(getErrorMessage(err, 'Could not start a conversation'), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const addContact = async (person: UserSummary) => {
    setBusyId(person._id);
    try {
      await api.post('/contacts', { contactId: person._id });
      toast(`${person.fullName} added to your contacts`, 'success');
      setResults((prev) => prev.map((u) => (u._id === person._id ? { ...u, isContact: true } : u)));
      await loadContacts();
    } catch (err) {
      toast(getErrorMessage(err, 'Could not add contact'), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const confirmRemove = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      await api.delete(`/contacts/${removeTarget._id}`);
      setContacts((prev) => prev.filter((c) => c._id !== removeTarget._id));
      setResults((prev) => prev.map((u) => (u._id === removeTarget._id ? { ...u, isContact: false } : u)));
      toast(`${removeTarget.fullName} removed from contacts`, 'success');
      setRemoveTarget(null);
    } catch (err) {
      toast(getErrorMessage(err, 'Could not remove contact'), 'error');
    } finally {
      setRemoving(false);
    }
  };

  const statusLine = (person: UserSummary) => {
    const live = presence[person._id];
    const online = live?.online ?? person.status === 'online';
    if (online) return 'Online';
    const lastSeen = live?.lastSeen ?? person.lastSeen;
    return lastSeen ? formatLastSeen(lastSeen) : 'Offline';
  };

  const renderPerson = (person: UserSummary, opts: { showRemove?: boolean } = {}) => {
    const live = presence[person._id];
    const online = live?.online ?? person.status === 'online';
    const busy = busyId === person._id;
    const contact = isContact(person._id);
    return (
      <li key={person._id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Avatar user={person} size="md" online={online} showStatus />
          <div className="min-w-0 flex-1">
            <Link to={`/app/profile/${person._id}`} className="block truncate text-sm font-bold text-slate-900 hover:text-indigo-600 hover:underline dark:text-white dark:hover:text-indigo-300">
              {person.fullName}
            </Link>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              @{person.username} · <span className={online ? 'font-medium text-emerald-600 dark:text-emerald-400' : ''}>{statusLine(person)}</span>
            </p>
            {person.bio && <p className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">{person.bio}</p>}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:justify-end">
          <Button size="sm" variant="secondary" onClick={() => void startChat(person)} loading={busy} leftIcon={<MessageSquarePlus className="h-4 w-4" />}>
            Message
          </Button>
          {contact && !opts.showRemove ? (
            <span className="inline-flex h-9 items-center rounded-xl bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              Contact
            </span>
          ) : contact && opts.showRemove ? (
            <Button size="sm" variant="danger-outline" onClick={() => setRemoveTarget(person)} leftIcon={<UserMinus className="h-4 w-4" />}>
              Remove
            </Button>
          ) : (
            <Button size="sm" variant="outline" onClick={() => void addContact(person)} disabled={busy} leftIcon={<UserPlus className="h-4 w-4" />}>
              Add contact
            </Button>
          )}
          <Link
            to={`/app/profile/${person._id}`}
            className="inline-flex h-9 items-center rounded-xl px-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Profile
          </Link>
        </div>
      </li>
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader
        title="Contacts"
        subtitle={`${contacts.length} contact${contacts.length === 1 ? '' : 's'} · Find people and start chatting`}
        actions={
          <Button size="sm" onClick={() => setTab('find')} leftIcon={<UserPlus className="h-4 w-4" />}>
            Find people
          </Button>
        }
      />

      <div className="flex-1 overflow-y-auto p-4 scrollbar-thin sm:p-6">
        <div className="mx-auto w-full max-w-3xl space-y-4">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80" role="tablist" aria-label="Contacts sections">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'contacts'}
              onClick={() => setTab('contacts')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition',
                tab === 'contacts' ? 'bg-white text-indigo-600 shadow-sm dark:bg-slate-900 dark:text-indigo-300' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              )}
            >
              <Users className="h-4 w-4" /> My contacts
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'find'}
              onClick={() => setTab('find')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition',
                tab === 'find' ? 'bg-white text-indigo-600 shadow-sm dark:bg-slate-900 dark:text-indigo-300' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              )}
            >
              <Search className="h-4 w-4" /> Find people
            </button>
          </div>

          {tab === 'contacts' ? (
            <div className="card overflow-hidden">
              {loading ? (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="flex items-center gap-3 px-4 py-3.5">
                      <Skeleton className="h-12 w-12 rounded-full" />
                      <div className="flex-1 space-y-2">
                        <Skeleton className="h-3.5 w-40" />
                        <Skeleton className="h-3 w-28" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : loadError ? (
                <div className="p-6 text-center">
                  <p className="text-sm text-rose-600 dark:text-rose-400">{loadError}</p>
                  <Button size="sm" variant="outline" className="mt-3" onClick={() => void loadContacts()}>
                    Try again
                  </Button>
                </div>
              ) : contacts.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title="No contacts yet"
                  description="Add people you chat with often to find them quickly. Search by name, username or email."
                  action={
                    <Button onClick={() => setTab('find')} leftIcon={<UserPlus className="h-4 w-4" />}>
                      Find people
                    </Button>
                  }
                />
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">{contacts.map((c) => renderPerson(c, { showRemove: true }))}</ul>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search by name, username or email…"
                  aria-label="Search for people"
                  className="field-input h-12 rounded-2xl pl-11 pr-10"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="card overflow-hidden">
                {query.trim().length < 2 ? (
                  <EmptyState
                    icon={Search}
                    title="Find people on Chatly"
                    description="Type at least 2 characters of a name, username or email address to search for people. Only users who allow email search can be found by email."
                  />
                ) : searching ? (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {[0, 1, 2].map((i) => (
                      <li key={i} className="flex items-center gap-3 px-4 py-3.5">
                        <Skeleton className="h-12 w-12 rounded-full" />
                        <div className="flex-1 space-y-2">
                          <Skeleton className="h-3.5 w-40" />
                          <Skeleton className="h-3 w-28" />
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : searchError ? (
                  <p className="px-4 py-8 text-center text-sm text-rose-600 dark:text-rose-400">{searchError}</p>
                ) : results.length === 0 ? (
                  <EmptyState
                    icon={Users}
                    title={`No people found for “${searchedFor || query.trim()}”`}
                    description="Try a different name, username or email address."
                  />
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">{results.map((u) => renderPerson(u))}</ul>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Remove contact?"
        description={removeTarget ? `Remove ${removeTarget.fullName} from your contacts? You can add them again later.` : undefined}
        confirmLabel="Remove"
        loading={removing}
        onConfirm={() => void confirmRemove()}
        onClose={() => {
          if (!removing) setRemoveTarget(null);
        }}
      />
    </div>
  );
}
