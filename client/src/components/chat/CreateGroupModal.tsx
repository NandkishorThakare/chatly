import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Search, UserPlus, Users, X } from 'lucide-react';
import { api, getErrorMessage, resolveMediaUrl, uploadWithProgress } from '../../lib/api';
import { useChat } from '../../context/ChatContext';
import { useToast } from '../../context/ToastContext';
import type { Conversation, UserSummary } from '../../types';
import { Avatar, Button, Input, Modal, Textarea } from '../ui';
import { MAX_UPLOAD_MB } from '../../lib/utils';

export function CreateGroupModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated?: (conversation: Conversation) => void;
}) {
  const { upsertConversation } = useChat();
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<UserSummary[]>([]);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState<UserSummary[]>([]);
  const [groupImage, setGroupImage] = useState('');
  const [imageUploading, setImageUploading] = useState(false);
  const [creating, setCreating] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestSeq = useRef(0);

  useEffect(() => {
    if (!open) return;
    setName('');
    setDescription('');
    setQuery('');
    setResults([]);
    setSelected([]);
    setGroupImage('');
    setImageUploading(false);
    setCreating(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (searchTimer.current) clearTimeout(searchTimer.current);
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    searchTimer.current = setTimeout(async () => {
      const seq = ++requestSeq.current;
      try {
        const { data } = await api.get('/users/search', { params: { q, limit: 20 } });
        if (seq === requestSeq.current) setResults(data.users || []);
      } catch {
        if (seq === requestSeq.current) setResults([]);
      } finally {
        if (seq === requestSeq.current) setSearching(false);
      }
    }, 320);
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
  }, [query, open]);

  const toggle = (user: UserSummary) => {
    setSelected((prev) => (prev.some((u) => u._id === user._id) ? prev.filter((u) => u._id !== user._id) : [...prev, user]));
  };

  const handleImage = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast('Please choose an image file for the group picture.', 'error');
      return;
    }
    if (file.size > MAX_UPLOAD_MB * 1024 * 1024) {
      toast(`Image is too large. Maximum size is ${MAX_UPLOAD_MB} MB.`, 'error');
      return;
    }
    setImageUploading(true);
    try {
      const uploaded = await uploadWithProgress('/uploads', file);
      setGroupImage(uploaded.url);
    } catch (err) {
      toast(getErrorMessage(err, 'Could not upload the group image'), 'error');
    } finally {
      setImageUploading(false);
    }
  };

  const create = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      toast('Please enter a group name.', 'error');
      return;
    }
    if (selected.length === 0) {
      toast('Select at least one member for the group.', 'error');
      return;
    }
    setCreating(true);
    try {
      const { data } = await api.post('/conversations', {
        isGroup: true,
        groupName: trimmed,
        memberIds: selected.map((u) => u._id),
        ...(description.trim() ? { groupDescription: description.trim() } : {}),
        ...(groupImage ? { groupImage } : {}),
      });
      if (data?.conversation) {
        upsertConversation(data.conversation);
        toast('Group created!', 'success');
        onCreated?.(data.conversation);
      }
      onClose();
    } catch (err) {
      toast(getErrorMessage(err, 'Could not create the group'), 'error');
    } finally {
      setCreating(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={creating ? () => {} : onClose}
      title="Create a group chat"
      description="Bring people together around a topic, project or plan."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={creating}>
            Cancel
          </Button>
          <Button onClick={() => void create()} loading={creating} leftIcon={<Users className="h-4 w-4" />}>
            Create group
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={imageUploading}
            className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 text-slate-400 transition hover:border-indigo-400 hover:text-indigo-500 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
            aria-label="Upload group picture"
          >
            {groupImage ? (
              <img src={resolveMediaUrl(groupImage)} alt="Group" className="h-full w-full object-cover" />
            ) : (
              <ImagePlus className="h-6 w-6" />
            )}
            {imageUploading && <span className="absolute inset-0 animate-pulse bg-white/70 dark:bg-slate-900/70" />}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              void handleImage(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <div className="min-w-0 flex-1">
            <Input
              label="Group name"
              placeholder="e.g. Weekend Hikers"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              required
            />
          </div>
        </div>

        <Textarea
          label="Description (optional)"
          placeholder="What's this group about?"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={250}
          rows={2}
          className="min-h-[68px]"
        />

        <div>
          <p className="mb-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">
            Members <span className="font-normal text-slate-400">({selected.length} selected)</span>
          </p>
          {selected.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {selected.map((u) => (
                <span
                  key={u._id}
                  className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 py-1 pl-1 pr-2 text-xs font-medium text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200"
                >
                  <Avatar user={u} size="xs" className="h-5 w-5 text-[9px]" />
                  {u.fullName}
                  <button type="button" onClick={() => toggle(u)} aria-label={`Remove ${u.fullName}`} className="rounded-full p-0.5 hover:bg-indigo-200/60 dark:hover:bg-indigo-500/30">
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
          <Input
            placeholder="Search people by name, username or email…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
            hint="Type at least 2 characters to search."
            autoComplete="off"
          />
          <div className="mt-2 max-h-52 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700">
            {query.trim().length < 2 ? (
              <p className="px-3 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                <UserPlus className="mx-auto mb-2 h-5 w-5 text-slate-400" />
                Search for people to add to your group.
              </p>
            ) : searching ? (
              <p className="px-3 py-6 text-center text-sm text-slate-500 dark:text-slate-400">Searching…</p>
            ) : results.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-slate-500 dark:text-slate-400">No people found for “{query.trim()}”.</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {results.map((u) => {
                  const checked = selected.some((s) => s._id === u._id);
                  return (
                    <li key={u._id}>
                      <button
                        type="button"
                        onClick={() => toggle(u)}
                        aria-pressed={checked}
                        className="flex w-full items-center gap-3 px-3 py-2 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
                      >
                        <Avatar user={u} size="sm" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{u.fullName}</span>
                          <span className="block truncate text-xs text-slate-500 dark:text-slate-400">@{u.username}</span>
                        </span>
                        <span
                          className={
                            checked
                              ? 'inline-flex h-5 w-5 items-center justify-center rounded-md bg-indigo-600 text-white'
                              : 'inline-flex h-5 w-5 items-center justify-center rounded-md border border-slate-300 dark:border-slate-600'
                          }
                        >
                          {checked && <span className="text-xs leading-none">✓</span>}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
