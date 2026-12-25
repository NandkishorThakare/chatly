import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  CheckCheck,
  CircleUserRound,
  ImagePlus,
  LockKeyhole,
  MessageCircle,
  MessagesSquare,
  Search,
  Smartphone,
  Users,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const FEATURES = [
  {
    icon: Zap,
    title: 'Real-time messaging',
    description: 'Messages, typing indicators, delivery ticks and read receipts arrive instantly over Socket.IO.',
  },
  {
    icon: Users,
    title: 'Groups & direct chats',
    description: 'Chat one-to-one or create groups with admins, member management and shared history.',
  },
  {
    icon: ImagePlus,
    title: 'Rich media sharing',
    description: 'Send photos, videos, audio and documents with upload progress and server-side validation.',
  },
  {
    icon: Search,
    title: 'Find anything fast',
    description: 'Search conversations, people and message history, with replies, reactions and forwarding.',
  },
  {
    icon: Bell,
    title: 'Smart notifications',
    description: 'Offline notifications, per-chat muting, notification sounds and optional browser push.',
  },
  {
    icon: LockKeyhole,
    title: 'Privacy & security',
    description: 'Secure sessions, email verification, blocking, reporting, privacy controls and an admin panel.',
  },
];

const STEPS = [
  { icon: CircleUserRound, title: 'Create your account', text: 'Sign up in seconds with your name, username and email.' },
  { icon: MessagesSquare, title: 'Start a conversation', text: 'Find people, add contacts, or spin up a group in a couple of clicks.' },
  { icon: Smartphone, title: 'Chat from any device', text: 'Responsive layout with dark mode keeps the conversation flowing everywhere.' },
];

export default function Landing() {
  const { user } = useAuth();

  return (
    <div className="min-h-full bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Nav */}
      <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-slate-50/80 backdrop-blur dark:border-slate-800/70 dark:bg-slate-950/80">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-600/25">
              <MessageCircle className="h-5 w-5" />
            </span>
            <span className="text-xl font-extrabold tracking-tight">Chatly</span>
          </Link>
          <nav className="flex items-center gap-2">
            {user ? (
              <Link
                to="/app"
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
              >
                Open Chatly <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex h-10 items-center rounded-xl px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white shadow-sm shadow-indigo-600/25 transition hover:bg-indigo-700"
                >
                  Get started
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-24 left-1/2 h-96 w-[48rem] -translate-x-1/2 rounded-full bg-indigo-500/15 blur-3xl dark:bg-indigo-500/10" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pb-20 pt-16 sm:px-6 lg:grid-cols-2 lg:pt-24">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-indigo-200/70 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Realtime messaging, done right
            </span>
            <h1 className="mt-5 text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
              Conversations that feel{' '}
              <span className="bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent dark:from-indigo-400 dark:to-violet-400">
                instant
              </span>
              .
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-400 sm:text-lg">
              Chatly brings direct messages, group chats, media sharing, read receipts and notifications together in one
              clean, fast app — on desktop and mobile.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                to={user ? '/app' : '/register'}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 text-base font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-700"
              >
                {user ? 'Continue to Chatly' : 'Create free account'} <ArrowRight className="h-5 w-5" />
              </Link>
              <Link
                to={user ? '/app' : '/login'}
                className="inline-flex h-12 items-center justify-center rounded-xl border border-slate-200 bg-white px-6 text-base font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {user ? 'Open chats' : 'Sign in'}
              </Link>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <CheckCheck className="h-4 w-4 text-indigo-500" /> Typing & read receipts
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCheck className="h-4 w-4 text-indigo-500" /> Group chats
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCheck className="h-4 w-4 text-indigo-500" /> Dark mode
              </span>
            </div>
          </div>

          {/* Mock chat UI */}
          <div className="relative mx-auto w-full max-w-md">
            <div className="absolute -inset-4 rounded-[2rem] bg-gradient-to-br from-indigo-500/20 via-violet-500/10 to-transparent blur-2xl" />
            <div className="relative overflow-hidden rounded-[1.75rem] border border-slate-200/80 bg-white shadow-2xl shadow-slate-900/10 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3.5 dark:border-slate-800">
                <span className="relative inline-flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-teal-500 text-sm font-bold text-white">
                  PR
                  <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">Priya Raman</p>
                  <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">Online</p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  <LockKeyhole className="h-3 w-3" /> Chat
                </span>
              </div>
              <div className="chat-surface space-y-3 px-4 py-5">
                <div className="flex justify-start">
                  <div className="max-w-[78%] rounded-2xl rounded-bl-md bg-white px-3.5 py-2.5 text-sm shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700">
                    Hey! Are we still on for the design review at 4? 🎨
                    <p className="mt-1 text-[10px] text-slate-400">10:12</p>
                  </div>
                </div>
                <div className="flex justify-end">
                  <div className="max-w-[78%] rounded-2xl rounded-br-md bg-indigo-600 px-3.5 py-2.5 text-sm text-white shadow-sm">
                    Absolutely — I&apos;ll bring the new mockups.
                    <p className="mt-1 flex items-center justify-end gap-1 text-[10px] text-indigo-100/80">
                      10:13 <CheckCheck className="h-3.5 w-3.5 text-sky-300" />
                    </p>
                  </div>
                </div>
                <div className="flex justify-start">
                  <div className="max-w-[78%] rounded-2xl rounded-bl-md bg-white px-3.5 py-2.5 text-sm shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700">
                    Perfect. Sending the agenda now 📎
                    <p className="mt-1 text-[10px] text-slate-400">10:14</p>
                  </div>
                </div>
                <div className="flex justify-start pl-1">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-medium text-slate-500 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-700">
                    <span className="flex items-end gap-0.5">
                      <span className="h-1.5 w-1.5 animate-bounce-dot rounded-full bg-indigo-500" />
                      <span className="h-1.5 w-1.5 animate-bounce-dot rounded-full bg-indigo-500 [animation-delay:0.15s]" />
                      <span className="h-1.5 w-1.5 animate-bounce-dot rounded-full bg-indigo-500 [animation-delay:0.3s]" />
                    </span>
                    Priya is typing
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 border-t border-slate-100 px-4 py-3 dark:border-slate-800">
                <span className="flex-1 rounded-2xl bg-slate-100 px-4 py-2.5 text-sm text-slate-400 dark:bg-slate-800">Type a message…</span>
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
                  <ArrowRight className="h-4 w-4" />
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Everything you need to stay in touch</h2>
          <p className="mt-3 text-slate-600 dark:text-slate-400">
            Thoughtful features that make everyday chatting effortless — without the clutter.
          </p>
        </div>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <div
              key={feature.title}
              className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
            >
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
                <feature.icon className="h-5 w-5" />
              </span>
              <h3 className="mt-4 text-base font-bold">{feature.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{feature.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="border-y border-slate-200/70 bg-white py-16 dark:border-slate-800/70 dark:bg-slate-900/40">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-center text-3xl font-extrabold tracking-tight sm:text-4xl">Up and running in minutes</h2>
          <div className="mt-12 grid gap-8 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <div key={step.title} className="relative text-center">
                <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-600/25">
                  <step.icon className="h-6 w-6" />
                </span>
                <p className="mt-4 text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">Step {index + 1}</p>
                <h3 className="mt-1 text-lg font-bold">{step.title}</h3>
                <p className="mx-auto mt-1.5 max-w-xs text-sm leading-relaxed text-slate-600 dark:text-slate-400">{step.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-indigo-600 to-violet-700 px-6 py-12 text-center text-white shadow-xl sm:px-12 sm:py-16">
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-20 -left-10 h-56 w-56 rounded-full bg-violet-400/20 blur-2xl" />
          <h2 className="relative text-3xl font-extrabold tracking-tight sm:text-4xl">Ready to start chatting?</h2>
          <p className="relative mx-auto mt-3 max-w-xl text-indigo-100">
            Join Chatly today and bring your one-to-one chats, groups and media together in one place.
          </p>
          <div className="relative mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link
              to={user ? '/app' : '/register'}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-white px-6 text-base font-semibold text-indigo-700 shadow-sm transition hover:bg-indigo-50"
            >
              {user ? 'Open Chatly' : 'Create your account'} <ArrowRight className="h-5 w-5" />
            </Link>
            <Link
              to={user ? '/app' : '/login'}
              className="inline-flex h-12 items-center justify-center rounded-xl border border-white/30 bg-white/10 px-6 text-base font-semibold text-white transition hover:bg-white/20"
            >
              {user ? 'Go to chats' : 'I already have an account'}
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200/70 py-8 dark:border-slate-800/70">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 text-sm text-slate-500 dark:text-slate-400 sm:flex-row sm:px-6">
          <span className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300">
            <MessageCircle className="h-4 w-4 text-indigo-600" /> Chatly
          </span>
          <span>Real-time messaging demo app · Built with React, Socket.IO &amp; MongoDB</span>
        </div>
      </footer>
    </div>
  );
}
