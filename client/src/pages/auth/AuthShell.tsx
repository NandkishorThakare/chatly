import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="relative flex min-h-full flex-col items-center justify-center overflow-hidden bg-slate-50 px-4 py-10 dark:bg-slate-950">
      <div className="pointer-events-none absolute -top-32 left-1/2 h-96 w-[42rem] -translate-x-1/2 rounded-full bg-indigo-500/15 blur-3xl dark:bg-indigo-500/10" />
      <div className="pointer-events-none absolute -bottom-40 right-0 h-80 w-80 rounded-full bg-violet-500/10 blur-3xl" />

      <Link to="/" className="relative mb-6 inline-flex items-center gap-2.5" aria-label="Chatly home">
        <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-600/25">
          <MessageCircle className="h-6 w-6" />
        </span>
        <span className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">Chatly</span>
      </Link>

      <div className="relative w-full max-w-md animate-slide-up rounded-3xl border border-slate-200/80 bg-white/95 p-6 shadow-soft backdrop-blur sm:p-8 dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{subtitle}</p>}
        </div>
        {children}
      </div>

      {footer && <div className="relative mt-5 text-center text-sm text-slate-600 dark:text-slate-400">{footer}</div>}
    </div>
  );
}

export function TextLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="font-semibold text-indigo-600 hover:text-indigo-700 hover:underline dark:text-indigo-400 dark:hover:text-indigo-300">
      {children}
    </Link>
  );
}
