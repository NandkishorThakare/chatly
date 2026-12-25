import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import {
  Check,
  FileText,
  Image as ImageIcon,
  Paperclip,
  Pencil,
  Reply,
  Send,
  Smile,
  X,
} from 'lucide-react';
import { getErrorMessage, uploadWithProgress } from '../../lib/api';
import {
  ACCEPT_ATTR,
  ALLOWED_UPLOAD_EXTENSIONS,
  MAX_UPLOAD_MB,
  cn,
  formatFileSize,
} from '../../lib/utils';
import type { Message, UploadedFile } from '../../types';
import { Button } from '../ui';
import { useToast } from '../../context/ToastContext';

const EMOJIS = [
  '😀', '😂', '😊', '😍', '🥳', '😎', '🤔', '😅', '😢', '😭', '😡', '🤯',
  '👍', '👎', '👏', '🙏', '💪', '🤝', '👋', '🔥', '❤️', '💯', '✨', '🎉',
  '🎂', '☕', '🍕', '⚽', '🚀', '🌙', '☀️', '✅', '👀', '💬', '📌', '⭐',
];

export interface MessageInputProps {
  conversationId: string;
  replyTarget: Message | null;
  editing: Message | null;
  onCancelReply: () => void;
  onCancelEdit: () => void;
  onSend: (input: {
    content: string;
    messageType: 'text' | 'image' | 'video' | 'audio' | 'file';
    attachment?: UploadedFile | null;
    replyTo?: string | null;
  }) => Promise<boolean>;
  onTyping: (isTyping: boolean) => void;
  disabled?: boolean;
  disabledReason?: string;
}

function validateFile(file: File): string | null {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (!ALLOWED_UPLOAD_EXTENSIONS.includes(ext)) {
    return `Unsupported file type ".${ext || '?'}". Allowed: ${ALLOWED_UPLOAD_EXTENSIONS.join(', ')}.`;
  }
  if (file.size === 0) return 'This file is empty.';
  if (file.size > MAX_UPLOAD_MB * 1024 * 1024) return `File is too large. Maximum size is ${MAX_UPLOAD_MB} MB.`;
  return null;
}

function attachmentPreview(msg: Message | null): string {
  if (!msg) return '';
  if (msg.deletedAt) return 'This message was deleted';
  if (msg.messageType === 'image') return msg.content ? `📷 ${msg.content}` : '📷 Photo';
  if (msg.messageType === 'video') return msg.content ? `🎥 ${msg.content}` : '🎥 Video';
  if (msg.messageType === 'audio') return '🎤 Voice message';
  if (msg.messageType === 'file') return `📎 ${msg.attachment?.name || 'File'}`;
  return msg.content;
}

export function MessageInput({
  conversationId,
  replyTarget,
  editing,
  onCancelReply,
  onCancelEdit,
  onSend,
  onTyping,
  disabled = false,
  disabledReason,
}: MessageInputProps) {
  const { toast } = useToast();
  const [text, setText] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [attachment, setAttachment] = useState<UploadedFile | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadName, setUploadName] = useState('');
  const [sending, setSending] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const emojiRef = useRef<HTMLDivElement>(null);
  const typingRef = useRef(false);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingStopRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopTyping = () => {
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    if (typingStopRef.current) {
      clearTimeout(typingStopRef.current);
      typingStopRef.current = null;
    }
    if (typingRef.current) {
      typingRef.current = false;
      onTyping(false);
    }
  };

  // Reset the composer when switching conversations.
  useEffect(() => {
    setText('');
    setAttachment(null);
    setEmojiOpen(false);
    setUploading(false);
    setUploadProgress(0);
    setUploadName('');
    stopTyping();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  // Populate the input when the user chooses "Edit".
  useEffect(() => {
    if (editing) {
      setText(editing.content || '');
      setAttachment(null);
      requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (el) {
          el.focus();
          el.setSelectionRange(el.value.length, el.value.length);
        }
      });
    } else {
      setText((prev) => (editing === null && replyTarget === null ? prev : prev));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing?._id]);

  useEffect(() => {
    if (replyTarget) textareaRef.current?.focus();
  }, [replyTarget?._id]);

  // Cleanup typing timers on unmount or conversation switch.
  useEffect(
    () => () => {
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      if (typingStopRef.current) clearTimeout(typingStopRef.current);
      if (typingRef.current) onTyping(false);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [conversationId]
  );

  // Close the emoji picker on outside click.
  useEffect(() => {
    if (!emojiOpen) return;
    const onDown = (event: MouseEvent) => {
      if (emojiRef.current && !emojiRef.current.contains(event.target as Node)) setEmojiOpen(false);
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setEmojiOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [emojiOpen]);

  // Auto-grow the textarea.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);

  const handleChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    setText(event.target.value);
    if (disabled) return;
    if (event.target.value.trim()) {
      if (!typingRef.current) {
        typingRef.current = true;
        onTyping(true);
      }
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      typingTimerRef.current = setTimeout(() => {
        if (typingRef.current) {
          typingRef.current = false;
          onTyping(false);
        }
      }, 1800);
    } else {
      stopTyping();
    }
  };

  const insertEmoji = (emoji: string) => {
    const el = textareaRef.current;
    if (!el) {
      setText((prev) => prev + emoji);
      return;
    }
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const next = text.slice(0, start) + emoji + text.slice(end);
    setText(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + emoji.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const pickFile = () => {
    if (disabled) return;
    fileInputRef.current?.click();
  };

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const problem = validateFile(file);
    if (problem) {
      toast(problem, 'error');
      return;
    }
    setUploading(true);
    setUploadProgress(0);
    setUploadName(file.name);
    try {
      const uploaded = await uploadWithProgress('/uploads', file, setUploadProgress);
      setAttachment(uploaded);
    } catch (err) {
      toast(getErrorMessage(err, 'Could not upload the file'), 'error');
    } finally {
      setUploading(false);
      setUploadProgress(0);
      setUploadName('');
    }
  };

  const submit = async () => {
    if (disabled || sending || uploading) return;
    const content = text.trim();

    if (editing) {
      if (!content) {
        toast('Message cannot be empty', 'error');
        return;
      }
      setSending(true);
      const ok = await onSend({ content, messageType: 'text' });
      setSending(false);
      if (ok) {
        setText('');
        onCancelEdit();
      }
      return;
    }

    if (!content && !attachment) return;
    stopTyping();
    setSending(true);
    const ok = await onSend({
      content,
      messageType: attachment ? attachment.messageType : 'text',
      attachment: attachment || null,
      replyTo: replyTarget?._id || null,
    });
    setSending(false);
    if (ok) {
      setText('');
      setAttachment(null);
      onCancelReply();
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void submit();
    }
    if (event.key === 'Escape') {
      if (editing) onCancelEdit();
      if (replyTarget) onCancelReply();
    }
  };

  if (disabled) {
    return (
      <div className="border-t border-slate-200 bg-white px-4 py-4 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        {disabledReason || 'You cannot send messages in this conversation.'}
      </div>
    );
  }

  const banner = editing ? 'edit' : replyTarget ? 'reply' : null;

  return (
    <div className="relative border-t border-slate-200 bg-white/95 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 sm:px-4">
      {banner && (
        <div className="mb-2 flex items-stretch gap-2 rounded-xl bg-slate-100 px-3 py-2 dark:bg-slate-800/80">
          <span className="w-0.5 shrink-0 rounded-full bg-indigo-500" />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-300">
              {editing ? <Pencil className="h-3 w-3" /> : <Reply className="h-3 w-3" />}
              {editing ? 'Editing message' : `Replying to ${replyTarget?.senderId?.fullName || 'message'}`}
            </p>
            <p className="truncate text-sm text-slate-600 dark:text-slate-300">
              {editing ? editing.content : attachmentPreview(replyTarget)}
            </p>
          </div>
          <button
            type="button"
            aria-label={editing ? 'Cancel editing' : 'Cancel reply'}
            onClick={editing ? onCancelEdit : onCancelReply}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-200 hover:text-slate-800 dark:hover:bg-slate-700 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {uploading && (
        <div className="mb-2 rounded-xl border border-indigo-100 bg-indigo-50 px-3 py-2 dark:border-indigo-500/20 dark:bg-indigo-500/10">
          <div className="mb-1 flex items-center justify-between gap-2 text-xs font-medium text-indigo-700 dark:text-indigo-200">
            <span className="truncate">Uploading {uploadName}…</span>
            <span>{uploadProgress}%</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-indigo-100 dark:bg-indigo-500/20">
            <div className="h-full rounded-full bg-indigo-600 transition-all" style={{ width: `${uploadProgress}%` }} />
          </div>
        </div>
      )}

      {attachment && !editing && (
        <div className="mb-2 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800/70">
          {attachment.kind === 'image' ? (
            <ImageIcon className="h-5 w-5 shrink-0 text-indigo-500" />
          ) : (
            <FileText className="h-5 w-5 shrink-0 text-indigo-500" />
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-700 dark:text-slate-200">{attachment.name}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {formatFileSize(attachment.size)} · ready to send
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAttachment(null)}
            aria-label="Remove attachment"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-200 hover:text-rose-600 dark:hover:bg-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {emojiOpen && (
        <div
          ref={emojiRef}
          className="absolute bottom-full left-3 z-30 mb-2 w-[min(20rem,calc(100vw-1.5rem))] animate-scale-in rounded-2xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900 sm:left-4"
        >
          <div className="grid grid-cols-8 gap-0.5">
            {EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => insertEmoji(emoji)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-xl transition hover:scale-110 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label={`Insert ${emoji}`}
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-end gap-2">
        {!editing && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPT_ATTR}
              className="hidden"
              onChange={handleFile}
              aria-label="Attach a file"
            />
            <button
              type="button"
              onClick={pickFile}
              disabled={uploading || sending}
              aria-label="Attach a file"
              title={`Attach a file (max ${MAX_UPLOAD_MB} MB)`}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-indigo-600 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-indigo-300"
            >
              <Paperclip className="h-5 w-5" />
            </button>
          </>
        )}

        <div className="relative min-w-0 flex-1">
          <textarea
            ref={textareaRef}
            value={text}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            rows={1}
            disabled={sending || uploading}
            placeholder={
              editing
                ? 'Edit your message…'
                : replyTarget
                  ? `Reply to ${replyTarget.senderId?.fullName || 'message'}…`
                  : 'Type a message…'
            }
            aria-label="Message"
            className="block max-h-40 w-full resize-none rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 pr-11 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-500/10 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-indigo-500 dark:focus:bg-slate-800"
          />
          {!editing && (
            <button
              type="button"
              onClick={() => setEmojiOpen((v) => !v)}
              aria-label="Insert emoji"
              aria-expanded={emojiOpen}
              className={cn(
                'absolute bottom-1.5 right-1.5 inline-flex h-8 w-8 items-center justify-center rounded-lg transition',
                emojiOpen
                  ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300'
                  : 'text-slate-400 hover:bg-slate-200/70 hover:text-slate-600 dark:hover:bg-slate-700 dark:hover:text-slate-200'
              )}
            >
              <Smile className="h-5 w-5" />
            </button>
          )}
        </div>

        <Button
          variant="primary"
          size="icon"
          onClick={() => void submit()}
          loading={sending}
          disabled={uploading || (!text.trim() && !attachment && !editing)}
          aria-label={editing ? 'Save changes' : 'Send message'}
          className="h-10 w-10 shrink-0 rounded-xl"
        >
          {!sending && (editing ? <Check className="h-5 w-5" /> : <Send className="h-4 w-4" />)}
        </Button>
      </div>
    </div>
  );
}
