import { useEffect, useState } from 'react';
import { Flag } from 'lucide-react';
import { api, getErrorMessage } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { Button, Modal, Textarea } from '../ui';

const REASONS = [
  { value: 'spam', label: 'Spam or unwanted messages' },
  { value: 'harassment', label: 'Harassment or bullying' },
  { value: 'inappropriate', label: 'Inappropriate content' },
  { value: 'impersonation', label: 'Impersonation or fake account' },
  { value: 'scam', label: 'Scam or fraud' },
  { value: 'other', label: 'Something else' },
];

export function ReportModal({
  open,
  reportedUser,
  conversationId,
  onClose,
}: {
  open: boolean;
  reportedUser: { _id: string; fullName: string; username?: string } | null;
  conversationId?: string | null;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const [reason, setReason] = useState('spam');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setReason('spam');
      setDetails('');
      setSubmitting(false);
    }
  }, [open]);

  const submit = async () => {
    if (!reportedUser) return;
    setSubmitting(true);
    try {
      await api.post('/reports', {
        reportedUserId: reportedUser._id,
        reason,
        details: details.trim(),
        ...(conversationId ? { conversationId } : {}),
      });
      toast('Thanks — your report has been submitted to moderators.', 'success');
      onClose();
    } catch (err) {
      toast(getErrorMessage(err, 'Could not submit the report'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={submitting ? () => {} : onClose}
      title="Report user"
      description={reportedUser ? `Tell us what went wrong with ${reportedUser.fullName} (@${reportedUser.username || ''}).` : undefined}
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => void submit()} loading={submitting} leftIcon={<Flag className="h-4 w-4" />}>
            Submit report
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <p className="mb-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">Reason</p>
          <div className="space-y-1.5">
            {REASONS.map((r) => (
              <label
                key={r.value}
                className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 px-3 py-2 text-sm transition hover:bg-slate-50 has-[:checked]:border-indigo-400 has-[:checked]:bg-indigo-50 dark:border-slate-700 dark:hover:bg-slate-800 dark:has-[:checked]:border-indigo-500 dark:has-[:checked]:bg-indigo-500/10"
              >
                <input
                  type="radio"
                  name="report-reason"
                  value={r.value}
                  checked={reason === r.value}
                  onChange={() => setReason(r.value)}
                  className="h-4 w-4 accent-indigo-600"
                />
                <span className="text-slate-700 dark:text-slate-200">{r.label}</span>
              </label>
            ))}
          </div>
        </div>
        <Textarea
          label="Additional details (optional)"
          placeholder="Share anything else that helps moderators understand the issue…"
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          maxLength={1000}
          rows={3}
        />
      </div>
    </Modal>
  );
}
