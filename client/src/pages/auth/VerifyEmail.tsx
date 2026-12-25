import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, MailCheck, MailQuestion, RefreshCw, XCircle } from 'lucide-react';
import { api, getErrorMessage } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Button, Spinner } from '../../components/ui';
import { AuthShell } from './AuthShell';

type Status = 'idle' | 'verifying' | 'verified' | 'error';

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const navigate = useNavigate();
  const { user, updateUser, refreshMe } = useAuth();
  const { toast } = useToast();

  const [status, setStatus] = useState<Status>(token ? 'verifying' : 'idle');
  const [message, setMessage] = useState('');
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState('');
  const [devLink, setDevLink] = useState('');
  const startedRef = useRef(false);

  const verify = useCallback(async (verificationToken: string) => {
    setStatus('verifying');
    setMessage('');
    try {
      const { data } = await api.post('/auth/verify-email', { token: verificationToken });
      setStatus('verified');
      setMessage(data.message || 'Your email address has been verified successfully!');
      updateUser({ emailVerified: true });
      toast('Email verified successfully!', 'success');
    } catch (err) {
      setStatus('error');
      setMessage(getErrorMessage(err, 'This verification link is invalid or has expired.'));
    }
  }, [toast, updateUser]);

  useEffect(() => {
    if (!token || startedRef.current) return;
    startedRef.current = true;
    void verify(token);
  }, [token, verify]);

  // If the signed-in user is already verified, show that immediately.
  useEffect(() => {
    if (!token && user?.emailVerified && status === 'idle') {
      setStatus('verified');
      setMessage('Your email address is already verified.');
    }
  }, [token, user?.emailVerified, status]);

  const resend = async () => {
    setResending(true);
    setResendMessage('');
    setDevLink('');
    try {
      const { data } = await api.post('/auth/resend-verification');
      setResendMessage(data.message || 'Verification email sent. Please check your inbox.');
      setDevLink(data.devLinks?.verificationUrl || '');
      void refreshMe();
    } catch (err) {
      setResendMessage(getErrorMessage(err, 'Could not resend the verification email.'));
    } finally {
      setResending(false);
    }
  };

  const goToApp = () => navigate('/app', { replace: true });

  return (
    <AuthShell
      title={
        status === 'verified'
          ? "You're verified!"
          : status === 'error'
            ? 'Verification failed'
            : status === 'verifying'
              ? 'Verifying your email…'
              : 'Verify your email'
      }
      subtitle={
        status === 'verified'
          ? 'Thanks for confirming your email address. Your account is fully set up.'
          : status === 'error'
            ? 'The link may be expired or already used. You can request a new one.'
            : status === 'verifying'
              ? 'Hang tight, this only takes a second.'
              : 'We sent a verification link to your email address. Click it to verify your account.'
      }
      footer={
        <Link to={user ? '/app' : '/login'} className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
          {user ? 'Skip for now — go to Chats' : 'Back to sign in'}
        </Link>
      }
    >
      <div className="space-y-4 text-center">
        {status === 'verifying' && (
          <div className="flex flex-col items-center gap-3 py-4">
            <Spinner className="h-8 w-8" />
            <p className="text-sm text-slate-500 dark:text-slate-400">Checking your verification link…</p>
          </div>
        )}

        {status === 'verified' && (
          <>
            <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
              <CheckCircle2 className="h-7 w-7" />
            </span>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{message}</p>
            <Button fullWidth size="lg" onClick={goToApp}>
              Continue to Chatly
            </Button>
          </>
        )}

        {status === 'error' && (
          <>
            <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
              <XCircle className="h-7 w-7" />
            </span>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{message}</p>
            {user && !user.emailVerified && (
              <Button fullWidth onClick={() => void resend()} loading={resending} leftIcon={<RefreshCw className="h-4 w-4" />}>
                Send a new verification link
              </Button>
            )}
            {resendMessage && <p className="text-sm text-slate-600 dark:text-slate-300">{resendMessage}</p>}
            {devLink && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-left text-xs dark:border-amber-500/30 dark:bg-amber-500/10">
                <p className="font-semibold text-amber-800 dark:text-amber-200">Development mode</p>
                <a href={devLink} className="mt-1 inline-block break-all font-semibold text-indigo-600 underline dark:text-indigo-300">
                  {devLink}
                </a>
              </div>
            )}
          </>
        )}

        {status === 'idle' && (
          <>
            {user?.emailVerified ? (
              <>
                <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
                  <MailCheck className="h-7 w-7" />
                </span>
                <p className="text-sm text-slate-600 dark:text-slate-300">Your email address is already verified.</p>
                <Button fullWidth size="lg" onClick={goToApp}>
                  Continue to Chatly
                </Button>
              </>
            ) : (
              <>
                <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
                  <MailQuestion className="h-7 w-7" />
                </span>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {user
                    ? "Didn't get the email? Request a new verification link below."
                    : 'Open the verification link from your email, or sign in to request a new one.'}
                </p>
                {user && (
                  <Button fullWidth onClick={() => void resend()} loading={resending} leftIcon={<RefreshCw className="h-4 w-4" />}>
                    Resend verification email
                  </Button>
                )}
                {resendMessage && <p className="text-sm text-slate-600 dark:text-slate-300">{resendMessage}</p>}
                {devLink && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-left text-xs dark:border-amber-500/30 dark:bg-amber-500/10">
                    <p className="font-semibold text-amber-800 dark:text-amber-200">Development mode</p>
                    <p className="mt-1 text-amber-700 dark:text-amber-200/80">Email delivery is not configured. Use this verification link:</p>
                    <a href={devLink} className="mt-1 inline-block break-all font-semibold text-indigo-600 underline dark:text-indigo-300">
                      {devLink}
                    </a>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </AuthShell>
  );
}
