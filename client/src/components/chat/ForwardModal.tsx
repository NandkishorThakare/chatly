import { useEffect, useMemo, useState } from 'react';
import { Forward as ForwardIcon, Search } from 'lucide-react';
import { useChat } from '../../context/ChatContext';
import { useToast } from '../../context/ToastContext';
import type { Message } from '../../types';
import { Avatar, Button, Input, Modal } from '../ui';
import { cn } from '../../lib/utils';

export function ForwardModal({
  open,
  message,
  onClose,
}: {
  open: boolean;
  message: Message | null;
  onClose: () => void;
}) {
  const { conversations, forwardMessage } = useChat();
  const { toast } = useToast();
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setPicked([]);
    setSending(false);
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return conversations
      .filter((c) => !c.isGroup || c.groupName)
      .filter((c) => {
        if (!q) return true;
        const name = c.isGroup ? c.groupName : c.otherUser?.fullName || c.otherUser?.username || '';
        return name.toLowerCase().includes(q);
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [conversations, query]);

  const toggle = (id: string) => {
    setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= 10 ? prev : [...prev, id]));
  };

  const submit = async () => {
    if (!message || picked.length === 0) return;
    setSending(true);
    const ok = await forwardMessage(message._id, picked);
    setSending(false);
    if (ok) {
      toast(`Forwarded to ${picked.length} chat${picked.length === 1 ? '' : 's'}`, 'success');
      onClose();
    }
  };

  return (
    <Modal
      open={open}
      onClose={sending ? () => {} : onClose}
      title="Forward message"
      description="Choose up to 10 chats to share this message with."
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={sending}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} loading={sending} disabled={picked.length === 0} leftIcon={<ForwardIcon className="h-4 w-4" />}>
            Forward{picked.length > 0 ? ` (${picked.length})` : ''}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {message && (
          <div className="rounded-xl bg-slate-100 px-3 py-2 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <span className="font-semibold text-slate-800 dark:text-slate-100">{message.senderId?.fullName}: </span>
            {message.deletedAt
              ? 'This message was deleted'
              : message.content || (message.messageType === 'image' ? '📷 Photo' : message.messageType === 'video' ? '🎥 Video' : message.messageType === 'file' ? `📎 ${message.attachment?.name || 'File'}` : 'Attachment')}
          </div>
        )}
        <Input
          placeholder="Search chats…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          leftIcon={<Search className="h-4 w-4" />}
          autoComplete="off"
        />
        <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700">
          {filtered.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-slate-500 dark:text-slate-400">No chats match your search.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((c) => {
                const checked = picked.includes(c._id);
                const label = c.isGroup ? c.groupName || 'Group chat' : c.otherUser?.fullName || 'Unknown user';
                return (
                  <li key={c._id}>
                    <button
                      type="button"
                      onClick={() => toggle(c._id)}
                      aria-pressed={checked}
                      className="flex w-full items-center gap-3 px-3 py-2 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    >
                      <Avatar
                        user={c.isGroup ? { fullName: c.groupName, username: c.groupName, profilePicture: c.groupImage } : c.otherUser}
                        size="sm"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{label}</span>
                        <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                          {c.isGroup ? `${c.participants.length} members` : `@${c.otherUser?.username || ''}`}
                        </span>
                      </span>
                      <span
                        className={cn(
                          'inline-flex h-5 w-5 items-center justify-center rounded-md border',
                          checked ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 dark:border-slate-600'
                        )}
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
    </Modal>
  );
}
