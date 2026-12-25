import { Link } from 'react-router-dom';
import { Home, MessageCircle, SearchX } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function NotFound() {
  const { user } = useAuth();
  return (
    <div className="flex min-h-full flex-col items-center justify-center bg-slate-50 px-4 py-16 text-center dark:bg-slate-950">
      <span className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
        <SearchX className="h-8 w-8" />
      </span>
      <p className="mt-6 text-sm font-bold uppercase tracking-widest text-indigo-600 dark:text-indigo-400">404</p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-4xl">Page not found</h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-500 dark:text-slate-400">
        The page you’re looking for doesn’t exist or may have been moved. Check the address, or head back to somewhere
        familiar.
      </p>
      <div className="mt-8 flex flex-col gap-2.5 sm:flex-row">
        <Link
          to={user ? '/app' : '/'}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white shadow-sm shadow-indigo-600/25 transition hover:bg-indigo-700"
        >
          {user ? <MessageCircle className="h-4 w-4" /> : <Home className="h-4 w-4" />}
          {user ? 'Back to chats' : 'Back to home'}
        </Link>
        {!user && (
          <Link
            to="/login"
            className="inline-flex h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Sign in
          </Link>
        )}
      </div>
    </div>
  );
}
