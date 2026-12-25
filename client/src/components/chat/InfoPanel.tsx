import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Camera,
  Check,
  Crown,
  Download,
  FileText,
  Flag,
  Image as ImageIcon,
  LogOut,
  Pencil,
  Search,
  ShieldCheck,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import { api, getErrorMessage, resolveMediaUrl, uploadWithProgress } from '../../lib/api';
import { cn, formatFileSize, formatLastSeen, formatMemberSince } from '../../lib/utils';
import type { Conversation, UserSummary } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { useToast } from '../../context/ToastContext';
import { Avatar, Badge, Button, ConfirmDialog, Input, Modal, Spinner, Textarea } from '../ui';
import { ReportModal } from './ReportModal';

type Tab = 'members' | 'media' | 'files';

export function InfoPanel({
  open,
  conversation,
  onClose,
}: {
  open: boolean;
  conversation: Conversation;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const { toast } = useToast();
  const { messagesByConv, loadInitialMessages, upsertConversation, removeConversationLocal } = useChat();
  const myId = user?._id || '';
  const isGroup = conversation.isGroup;
  const isAdmin = isGroup && conversation.mySettings.role === 'admin';
  const other = conversation.otherUser;

  const [tab, setTab] = useState<Tab>(isGroup ? 'members' : 'media');
  const [reportOpen, setReportOpen] = useState(false);
  const [blockBusy, setBlockBusy] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveBusy, setLeaveBusy] = useState(false);
  const [local, setLocal] = useState(conversation);
  const [freshLoading, setFreshLoading] = useState(false);

  // Group editing state
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(conversation.groupName || '');
  const [description, setDescription] = useState(conversation.groupDescription || '');
  const [savingInfo, setSavingInfo] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Member management state
  const [addOpen, setAddOpen] = useState(false);
  const [memberQuery, setMemberQuery] = useState('');
  const [memberResults, setMemberResults] = useState<UserSummary[]>([]);
  const [memberSearching, setMemberSearching] = useState(false);
  const [memberBusy, setMemberBusy] = useState<string | null>(null);
  const memberTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const current = local._id === conversation._id ? local : conversation;
  useEffect(() => {
    setLocal(conversation);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversation._id]);

  // Keep local copy in sync with realtime updates to the same conversation.
  useEffect(() => {
    if (local._id === conversation._id) {
      setLocal((prev) => (JSON.stringify(prev) === JSON.stringify(conversation) ? prev : conversation));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversation]);

  useEffect(() => {
    setTab(isGroup ? 'members' : 'media');
    setEditing(false);
    setAddOpen(false);
    setMemberQuery('');
    setMemberResults([]);
    setName(conversation.groupName || '');
    setDescription(conversation.groupDescription || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversation._id]);

  const refresh = useCallback(async () => {
    setFreshLoading(true);
    try {
      const { data } = await api.get(`/conversations/${conversation._id}`);
      if (data?.conversation) {
        setLocal(data.conversation);
        upsertConversation(data.conversation);
      }
    } catch (err) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 404) removeConversationLocal(conversation._id);
    } finally {
      setFreshLoading(false);
    }
  }, [conversation._id, removeConversationLocal, upsertConversation]);

  useEffect(() => {
    if (!open) return;
    void refresh();
    void loadInitialMessages(conversation._id);
  }, [open, conversation._id, refresh, loadInitialMessages]);

  const messages = messagesByConv[conversation._id] || [];
  const media = useMemo(
    () =>
      messages
        .filter((m) => !m.deletedAt && m.messageType === 'image' && (m.attachment?.url || m.attachmentUrl))
        .map((m) => ({ _id: m._id, url: m.attachment?.url || m.attachmentUrl, name: m.attachment?.name || 'Image', createdAt: m.createdAt })),
    [messages]
  );
  const files = useMemo(
    () =>
      messages
        .filter((m) => !m.deletedAt && (m.messageType === 'file' || m.messageType === 'video' || m.messageType === 'audio') && (m.attachment?.url || m.attachmentUrl))
        .map((m) => ({
          _id: m._id,
          url: m.attachment?.url || m.attachmentUrl,
          name: m.attachment?.name || 'Attachment',
          size: m.attachment?.size || 0,
          createdAt: m.createdAt,
        })),
    [messages]
  );

  const muted = current.mySettings.muted;

  const toggleMute = async () => {
    try {
      const { data } = await api.patch(`/conversations/${current._id}/settings`, { muted: !muted });
      if (data?.conversation) {
        setLocal(data.conversation);
        upsertConversation(data.conversation);
      }
      toast(muted ? 'Notifications unmuted for this chat' : 'Notifications muted for this chat', 'success');
    } catch (err) {
      toast(getErrorMessage(err, 'Could not update notification settings'), 'error');
    }
  };

  const toggleBlock = async () => {
    if (!other) return;
    setBlockBusy(true);
    try {
      if (current.blocked) await api.delete(`/users/${other._id}/block`);
      else await api.post(`/users/${other._id}/block`);
      await refresh();
      toast(current.blocked ? `${other.fullName} has been unblocked` : `${other.fullName} has been blocked`, 'success');
    } catch (err) {
      toast(getErrorMessage(err, 'Could not update block status'), 'error');
    } finally {
      setBlockBusy(false);
    }
  };

  const saveGroupInfo = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      toast('Group name cannot be empty.', 'error');
      return;
    }
    setSavingInfo(true);
    try {
      const { data } = await api.patch(`/conversations/${current._id}`, {
        groupName: trimmed,
        groupDescription: description.trim(),
      });
      if (data?.conversation) {
        setLocal(data.conversation);
        upsertConversation(data.conversation);
      }
      setEditing(false);
      toast('Group details updated', 'success');
    } catch (err) {
      toast(getErrorMessage(err, 'Could not update the group'), 'error');
    } finally {
      setSavingInfo(false);
    }
  };

  const changeGroupImage = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast('Please choose an image file.', 'error');
      return;
    }
    setImageBusy(true);
    try {
      const uploaded = await uploadWithProgress('/uploads', file);
      const { data } = await api.patch(`/conversations/${current._id}`, { groupImage: uploaded.url });
      if (data?.conversation) {
        setLocal(data.conversation);
        upsertConversation(data.conversation);
      }
      toast('Group picture updated', 'success');
    } catch (err) {
      toast(getErrorMessage(err, 'Could not update the group picture'), 'error');
    } finally {
      setImageBusy(false);
    }
  };

  const removeMember = async (member: UserSummary) => {
    setMemberBusy(member._id);
    try {
      const { data } = await api.delete(`/conversations/${current._id}/members/${member._id}`);
      if (data?.conversation) {
        setLocal(data.conversation);
        upsertConversation(data.conversation);
      }
      toast(`${member.fullName} was removed from the group`, 'success');
    } catch (err) {
      toast(getErrorMessage(err, 'Could not remove the member'), 'error');
    } finally {
      setMemberBusy(null);
    }
  };

  const toggleRole = async (member: UserSummary & { memberRole?: string }) => {
    setMemberBusy(member._id);
    try {
      const nextRole = member.memberRole === 'admin' ? 'member' : 'admin';
      const { data } = await api.patch(`/conversations/${current._id}/members/${member._id}`, { role: nextRole });
      if (data?.conversation) {
        setLocal(data.conversation);
        upsertConversation(data.conversation);
      }
      toast(`${member.fullName} is ${nextRole === 'admin' ? 'now an admin' : 'no longer an admin'}`, 'success');
    } catch (err) {
      toast(getErrorMessage(err, 'Could not update the member role'), 'error');
    } finally {
      setMemberBusy(null);
    }
  };

  const leaveGroup = async () => {
    setLeaveBusy(true);
    try {
      const { data } = await api.post(`/conversations/${current._id}/leave`);
      toast(data?.message || 'You left the group', 'success');
      removeConversationLocal(current._id);
      setLeaveOpen(false);
      onClose();
    } catch (err) {
      toast(getErrorMessage(err, 'Could not leave the group'), 'error');
    } finally {
      setLeaveBusy(false);
    }
  };

  useEffect(() => {
    if (!addOpen) return;
    if (memberTimer.current) clearTimeout(memberTimer.current);
    const q = memberQuery.trim();
    if (q.length < 2) {
      setMemberResults([]);
      setMemberSearching(false);
      return;
    }
    setMemberSearching(true);
    memberTimer.current = setTimeout(async () => {
      try {
        const { data } = await api.get('/users/search', { params: { q, limit: 20 } });
        const existing = new Set(current.participants.map((p) => p._id));
        setMemberResults((data.users || []).filter((u: UserSummary) => !existing.has(u._id)));
      } catch {
        setMemberResults([]);
      } finally {
        setMemberSearching(false);
      }
    }, 320);
    return () => {
      if (memberTimer.current) clearTimeout(memberTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memberQuery, addOpen]);

  const addMember = async (person: UserSummary) => {
    setMemberBusy(person._id);
    try {
      const { data } = await api.post(`/conversations/${current._id}/members`, { userIds: [person._id] });
      if (data?.conversation) {
        setLocal(data.conversation);
        upsertConversation(data.conversation);
      }
      setMemberResults((prev) => prev.filter((u) => u._id !== person._id));
      toast(`${person.fullName} was added to the group`, 'success');
    } catch (err) {
      toast(getErrorMessage(err, 'Could not add the member'), 'error');
    } finally {
      setMemberBusy(null);
    }
  };

  if (!open) return null;

  const headerUser = isGroup
    ? { fullName: current.groupName || 'Group chat', username: current.groupName || 'group', profilePicture: current.groupImage }
    : other;
  const title = isGroup ? current.groupName || 'Group chat' : other?.fullName || 'Unknown user';
  const subtitle = isGroup
    ? `Group · ${current.participants.length} member${current.participants.length === 1 ? '' : 's'}`
    : other
      ? other.status === 'online'
        ? 'Online'
        : formatLastSeen(other.lastSeen)
      : '';

  const tabs: { key: Tab; label: string }[] = isGroup
    ? [
        { key: 'members', label: `Members (${current.participants.length})` },
        { key: 'media', label: `Media (${media.length})` },
        { key: 'files', label: `Files (${files.length})` },
      ]
    : [
        { key: 'media', label: `Media (${media.length})` },
        { key: 'files', label: `Files (${files.length})` },
      ];

  return (
    <>
      <aside
        className="flex h-full w-full flex-col border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:w-96"
        aria-label="Conversation details"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Details</h2>
          <button type="button" onClick={onClose} aria-label="Close details" className="icon-btn h-9 w-9">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-thin">
          <div className="flex flex-col items-center px-5 pb-5 pt-6 text-center">
            <div className="relative">
              <Avatar user={headerUser} size="xl" online={!isGroup && other?.status === 'online'} showStatus={!isGroup} />
              {isGroup && isAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    disabled={imageBusy}
                    aria-label="Change group picture"
                    className="absolute bottom-0 right-0 inline-flex h-8 w-8 items-center justify-center rounded-full bg-indigo-600 text-white shadow-md ring-2 ring-white transition hover:bg-indigo-700 disabled:opacity-60 dark:ring-slate-900"
                  >
                    {imageBusy ? <Spinner className="h-4 w-4 text-white" /> : <Camera className="h-4 w-4" />}
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      void changeGroupImage(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </>
              )}
            </div>
            <h3 className="mt-3 max-w-full truncate text-lg font-bold text-slate-900 dark:text-white">{title}</h3>
            {isGroup ? (
              <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
            ) : other ? (
              <>
                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                  @{other.username} · {subtitle}
                </p>
                {other.bio && <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{other.bio}</p>}
                <p className="mt-1 text-xs text-slate-400">{formatMemberSince(other.createdAt)}</p>
              </>
            ) : null}

            {!isGroup && other && (
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Button variant={current.blocked ? 'secondary' : 'outline'} size="sm" onClick={() => void toggleBlock()} loading={blockBusy} leftIcon={<Ban className="h-4 w-4" />}>
                  {current.blocked ? 'Unblock' : 'Block'}
                </Button>
                <Button variant="outline" size="sm" onClick={() => setReportOpen(true)} leftIcon={<Flag className="h-4 w-4" />}>
                  Report
                </Button>
                <Button variant={muted ? 'secondary' : 'outline'} size="sm" onClick={() => void toggleMute()} leftIcon={<ShieldCheck className="h-4 w-4" />}>
                  {muted ? 'Unmute' : 'Mute'}
                </Button>
              </div>
            )}

            {isGroup && (
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Button variant={muted ? 'secondary' : 'outline'} size="sm" onClick={() => void toggleMute()}>
                  {muted ? 'Unmute notifications' : 'Mute notifications'}
                </Button>
                <Button variant="danger-outline" size="sm" onClick={() => setLeaveOpen(true)} leftIcon={<LogOut className="h-4 w-4" />}>
                  Leave group
                </Button>
              </div>
            )}
          </div>

          {isGroup && (
            <div className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
              {editing ? (
                <div className="space-y-3">
                  <Input label="Group name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
                  <Textarea
                    label="Description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    maxLength={250}
                    rows={3}
                    placeholder="What's this group about?"
                  />
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditing(false);
                        setName(current.groupName || '');
                        setDescription(current.groupDescription || '');
                      }}
                    >
                      Cancel
                    </Button>
                    <Button size="sm" onClick={() => void saveGroupInfo()} loading={savingInfo} leftIcon={<Check className="h-4 w-4" />}>
                      Save
                    </Button>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">About</p>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setName(current.groupName || '');
                          setDescription(current.groupDescription || '');
                          setEditing(true);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-300"
                      >
                        <Pencil className="h-3 w-3" /> Edit
                      </button>
                    )}
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {current.groupDescription || 'No description yet.'}
                  </p>
                  <p className="mt-2 text-xs text-slate-400">Created {formatMemberSince(current.createdAt)}</p>
                </div>
              )}
            </div>
          )}

          {/* Tabs */}
          <div className="flex border-y border-slate-200 dark:border-slate-800" role="tablist">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => setTab(t.key)}
                className={cn(
                  'flex-1 border-b-2 px-2 py-2.5 text-xs font-semibold transition',
                  tab === t.key
                    ? 'border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-300'
                    : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="p-4">
            {tab === 'members' && isGroup && (
              <div className="space-y-1">
                {isAdmin && (
                  <div className="mb-3">
                    {addOpen ? (
                      <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                        <div className="mb-2 flex items-center justify-between">
                          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Add people</p>
                          <button type="button" onClick={() => { setAddOpen(false); setMemberQuery(''); setMemberResults([]); }} className="icon-btn h-8 w-8" aria-label="Close add people">
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                        <Input
                          placeholder="Search people…"
                          value={memberQuery}
                          onChange={(e) => setMemberQuery(e.target.value)}
                          leftIcon={<Search className="h-4 w-4" />}
                          autoComplete="off"
                          autoFocus
                        />
                        <div className="mt-2 max-h-48 overflow-y-auto">
                          {memberQuery.trim().length < 2 ? (
                            <p className="py-4 text-center text-xs text-slate-400">Type at least 2 characters.</p>
                          ) : memberSearching ? (
                            <p className="py-4 text-center text-xs text-slate-400">Searching…</p>
                          ) : memberResults.length === 0 ? (
                            <p className="py-4 text-center text-xs text-slate-400">No new people found.</p>
                          ) : (
                            memberResults.map((u) => (
                              <div key={u._id} className="flex items-center gap-2 rounded-lg px-1 py-1.5">
                                <Avatar user={u} size="xs" />
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{u.fullName}</p>
                                  <p className="truncate text-xs text-slate-400">@{u.username}</p>
                                </div>
                                <Button size="sm" variant="secondary" onClick={() => void addMember(u)} loading={memberBusy === u._id} leftIcon={<UserPlus className="h-3.5 w-3.5" />}>
                                  Add
                                </Button>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    ) : (
                      <Button variant="secondary" size="sm" fullWidth onClick={() => setAddOpen(true)} leftIcon={<UserPlus className="h-4 w-4" />}>
                        Add members
                      </Button>
                    )}
                  </div>
                )}
                {current.participants.map((p) => {
                  const isMe = p._id === myId;
                  const busy = memberBusy === p._id;
                  return (
                    <div key={p._id} className="flex items-center gap-2.5 rounded-xl px-1 py-1.5">
                      <Avatar user={p} size="sm" online={p.status === 'online'} showStatus />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                          {p.fullName}
                          {isMe && <span className="ml-1.5 text-xs font-normal text-slate-400">(you)</span>}
                        </p>
                        <p className="truncate text-xs text-slate-400">@{p.username}</p>
                      </div>
                      {p.memberRole === 'admin' && (
                        <Badge tone="indigo" className="gap-1">
                          <Crown className="h-3 w-3" /> Admin
                        </Badge>
                      )}
                      {isAdmin && !isMe && (
                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void toggleRole(p)}
                            title={p.memberRole === 'admin' ? 'Demote to member' : 'Make admin'}
                            aria-label={p.memberRole === 'admin' ? `Demote ${p.fullName} to member` : `Make ${p.fullName} an admin`}
                            className="icon-btn h-8 w-8 disabled:opacity-40"
                          >
                            <Crown className={cn('h-4 w-4', p.memberRole === 'admin' && 'text-amber-500')} />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void removeMember(p)}
                            title="Remove from group"
                            aria-label={`Remove ${p.fullName} from group`}
                            className="icon-btn h-8 w-8 text-rose-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 dark:hover:bg-rose-500/10"
                          >
                            <UserMinus className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'media' && (
              <>
                {media.length === 0 ? (
                  <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    <ImageIcon className="mx-auto mb-2 h-6 w-6 text-slate-300 dark:text-slate-600" />
                    No shared photos yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-1.5">
                    {media.map((m) => (
                      <a
                        key={m._id}
                        href={resolveMediaUrl(m.url)}
                        target="_blank"
                        rel="noreferrer"
                        className="group relative aspect-square overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-800"
                      >
                        <img src={resolveMediaUrl(m.url)} alt={m.name} loading="lazy" className="h-full w-full object-cover transition group-hover:scale-105" />
                      </a>
                    ))}
                  </div>
                )}
              </>
            )}

            {tab === 'files' && (
              <>
                {files.length === 0 ? (
                  <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    <FileText className="mx-auto mb-2 h-6 w-6 text-slate-300 dark:text-slate-600" />
                    No shared files yet.
                  </div>
                ) : (
                  <ul className="space-y-1.5">
                    {files.map((f) => (
                      <li key={f._id}>
                        <a
                          href={resolveMediaUrl(f.url)}
                          download={f.name}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 py-2 transition hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/60"
                        >
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
                            <FileText className="h-4 w-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-slate-800 dark:text-slate-100">{f.name}</span>
                            <span className="block text-xs text-slate-400">{formatFileSize(f.size)}</span>
                          </span>
                          <Download className="h-4 w-4 shrink-0 text-slate-400" />
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>

          {freshLoading && <p className="px-4 pb-4 text-center text-xs text-slate-400">Refreshing details…</p>}
        </div>
      </aside>

      {other && (
        <ReportModal open={reportOpen} reportedUser={other} conversationId={current._id} onClose={() => setReportOpen(false)} />
      )}
      <ConfirmDialog
        open={leaveOpen}
        title="Leave this group?"
        description="You will stop receiving messages from this group. Other members will still see the conversation history."
        confirmLabel="Leave group"
        loading={leaveBusy}
        onConfirm={() => void leaveGroup()}
        onClose={() => setLeaveOpen(false)}
      />
    </>
  );
}
