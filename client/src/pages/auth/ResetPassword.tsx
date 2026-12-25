import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, KeyRound, LockKeyhole } from 'lucide-react';
import { api, getErrorMessage } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { Button, Input } from '../../components/ui';
import { AuthShell } from './AuthShell';

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const { toast } = useToast();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    const next: Record<string, string> = {};
    if (password.length < 8) next.password = 'Password must be at least 8 characters long.';
    else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) next.password = 'Password must include at least one letter and one number.';
    if (confirmPassword !== password) next.confirmPassword = 'Passwords do not match.';
    setErrors(next);
    if (Object.keys(next).length > 0 || !token) return;

    setLoading(true);
    try {
      const { data } = await api.post('/auth/reset-password', { token, password, confirmPassword });
      toast(data.message || 'Password updated successfully', 'success');
      setDone(true);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not reset your password. Please request a new link.'));
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <AuthShell title="Invalid reset link" subtitle="This link is missing its reset token or it may have been copied incorrectly.">
        <div className="space-y-4 text-center">
          <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
            <KeyRound className="h-7 w-7" />
          </span>
          <p className="text-sm text-slate-600 dark:text-slate-300">Request a fresh password reset link to continue.</p>
          <Link to="/forgot-password">
            <Button fullWidth>Request a new link</Button>
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={done ? 'Password updated' : 'Choose a new password'}
      subtitle={done ? 'Your password has been changed and all other sessions were signed out.' : 'Make sure it is at least 8 characters and includes a letter and a number.'}
      footer={
        <Link to="/login" className="inline-flex items-center gap-1.5 font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
          <ArrowLeft className="h-4 w-4" /> Back to sign in
        </Link>
      }
    >
      {done ? (
        <div className="space-y-4 text-center">
          <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
            <KeyRound className="h-7 w-7" />
          </span>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            You can now sign in with your new password.
          </p>
          <Link to="/login" className="block">
            <Button fullWidth size="lg">Go to sign in</Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Input
            label="New password"
            type="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            leftIcon={<LockKeyhole className="h-4 w-4" />}
            error={errors.password}
            required
          />
          <Input
            label="Confirm new password"
            type="password"
            autoComplete="new-password"
            placeholder="Repeat your new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            leftIcon={<LockKeyhole className="h-4 w-4" />}
            error={errors.confirmPassword}
            required
          />
          {error && (
            <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              {error}
            </p>
          )}
          <Button type="submit" fullWidth size="lg" loading={loading}>
            {loading ? 'Updating password…' : 'Update password'}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
