import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { AtSign, LockKeyhole, Mail, UserRound } from 'lucide-react';
import { api, getErrorMessage } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Button, Input } from '../../components/ui';
import { AuthShell, TextLink } from './AuthShell';

export default function Register() {
  const { signIn } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const validate = () => {
    const next: Record<string, string> = {};
    if (fullName.trim().length < 2) next.fullName = 'Full name must be at least 2 characters.';
    if (!/^[a-z0-9_.]{3,24}$/i.test(username.trim())) {
      next.username = 'Username must be 3–24 characters and may contain letters, numbers, dots and underscores.';
    }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) next.email = 'Please enter a valid email address.';
    if (password.length < 8) next.password = 'Password must be at least 8 characters long.';
    else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) next.password = 'Password must include at least one letter and one number.';
    if (confirmPassword !== password) next.confirmPassword = 'Passwords do not match.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!validate()) return;
    setLoading(true);
    try {
      const { data } = await api.post('/auth/register', {
        fullName: fullName.trim(),
        username: username.trim().toLowerCase(),
        email: email.trim().toLowerCase(),
        password,
        confirmPassword,
      });
      signIn({ token: data.token, user: data.user }, false);
      toast('Welcome to Chatly! Your account is ready.', 'success');

      // If email delivery is not configured, the dev API returns a verification link.
      const verificationUrl: string | undefined = data.devLinks?.verificationUrl;
      if (verificationUrl) {
        try {
          const url = new URL(verificationUrl, window.location.origin);
          navigate(`/verify-email${url.search}`, { replace: true });
          return;
        } catch {
          /* fall through to the dashboard */
        }
      }
      navigate('/app', { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, 'Could not create your account. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Create your account"
      subtitle="Join Chatly and start real-time conversations in seconds."
      footer={
        <span>
          Already have an account? <TextLink to="/login">Sign in</TextLink>
        </span>
      }
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Input
          label="Full name"
          autoComplete="name"
          placeholder="e.g. Alex Morgan"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          leftIcon={<UserRound className="h-4 w-4" />}
          error={errors.fullName}
          required
        />
        <Input
          label="Username"
          autoComplete="username"
          placeholder="e.g. alex_morgan"
          value={username}
          onChange={(e) => setUsername(e.target.value.toLowerCase())}
          leftIcon={<AtSign className="h-4 w-4" />}
          error={errors.username}
          hint={!errors.username ? '3–24 characters: letters, numbers, dots and underscores.' : undefined}
          required
        />
        <Input
          label="Email address"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          leftIcon={<Mail className="h-4 w-4" />}
          error={errors.email}
          required
        />
        <Input
          label="Password"
          type="password"
          autoComplete="new-password"
          placeholder="At least 8 characters"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          leftIcon={<LockKeyhole className="h-4 w-4" />}
          error={errors.password}
          hint={!errors.password ? 'Use at least 8 characters with a letter and a number.' : undefined}
          required
        />
        <Input
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          placeholder="Repeat your password"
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
          {loading ? 'Creating your account…' : 'Create account'}
        </Button>
        <p className="text-center text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          By creating an account you agree to keep the conversation respectful and follow the community guidelines.
        </p>
      </form>
    </AuthShell>
  );
}
