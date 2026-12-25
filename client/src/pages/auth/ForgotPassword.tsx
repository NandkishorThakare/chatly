import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Mail, MailCheck } from 'lucide-react';
import { api, getErrorMessage } from '../../lib/api';
import { Button, Input } from '../../components/ui';
import { AuthShell, TextLink } from './AuthShell';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState('');
  const [resetUrl, setResetUrl] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    setLoading(true);
    try {
      const { data } = await api.post('/auth/forgot-password', { email: email.trim() });
      setMessage(data.message || 'Check your inbox for a password reset link.');
      setResetUrl(data.devLinks?.resetUrl || '');
      setSent(true);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not send the reset email. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Forgot your password?"
      subtitle="Enter the email linked to your account and we'll send you a reset link."
      footer={
        <Link to="/login" className="inline-flex items-center gap-1.5 font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
          <ArrowLeft className="h-4 w-4" /> Back to sign in
        </Link>
      }
    >
      {sent ? (
        <div className="space-y-4 text-center">
          <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
            <MailCheck className="h-7 w-7" />
          </span>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{message}</p>
          {resetUrl && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-left text-sm dark:border-amber-500/30 dark:bg-amber-500/10">
              <p className="font-semibold text-amber-800 dark:text-amber-200">Development mode</p>
              <p className="mt-1 text-xs leading-relaxed text-amber-700 dark:text-amber-200/80">
                Email delivery is not configured on this server. Use this one-time link to reset your password:
              </p>
              <a
                href={resetUrl}
                className="mt-2 inline-block break-all text-xs font-semibold text-indigo-600 underline hover:text-indigo-700 dark:text-indigo-300"
              >
                {resetUrl}
              </a>
            </div>
          )}
          <Button variant="outline" fullWidth onClick={() => { setSent(false); setResetUrl(''); }}>
            Send to a different email
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Input
            label="Email address"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            leftIcon={<Mail className="h-4 w-4" />}
            error={error}
            required
          />
          <Button type="submit" fullWidth size="lg" loading={loading}>
            {loading ? 'Sending…' : 'Send reset link'}
          </Button>
          <p className="text-center text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Remembered it? <TextLink to="/login">Sign in instead</TextLink>
          </p>
        </form>
      )}
    </AuthShell>
  );
}
