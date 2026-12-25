import { Link } from 'react-router-dom';
import { MessageSquarePlus, MessagesSquare, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { Avatar } from '../components/ui';
import { ConversationList } from '../components/chat/ConversationList';

export default function Dashboard() {
  const { user } = useAuth();
  const { conversations, unreadTotal } = useChat();
  const firstName = user?.fullName?.split(' ')[0] || 'there';
  const recent = conversations.filter((c) => !c.mySettings.archived).length;
  const groups = conversations.filter((c) => c.isGroup).length;

  return (
    <>
      {/* Mobile: the list is the dashboard */}
      <div className="h-full min-h-0 lg:hidden">
        <ConversationList />
      </div>

      {/* Desktop: welcome / overview panel */}
      <div className="hidden h-full min-h-0 flex-1 items-center justify-center overflow-y-auto p-8 lg:flex">
        <div className="w-full max-w-xl text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-xl shadow-indigo-600/25">
            <MessagesSquare className="h-10 w-10" />
          </div>
          <h1 className="mt-6 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">Welcome back, {firstName}!</h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            Pick a conversation from the sidebar to jump back in, or search for someone new to start a fresh chat.
          </p>

          <div className="mt-8 grid grid-cols-3 gap-3">
            <div className="card p-4">
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white">{recent}</p>
              <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">Active chats</p>
            </div>
            <div className="card p-4">
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white">{groups}</p>
              <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">Groups</p>
            </div>
            <div className="card p-4">
              <p className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-300">{unreadTotal}</p>
              <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">Unread messages</p>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap justify-center gap-2.5">
            <Link
              to="/app/contacts"
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Users className="h-4 w-4" /> Find people
            </Link>
            <Link
              to="/app/notifications"
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <MessageSquarePlus className="h-4 w-4" /> Notifications
            </Link>
            {user?.role === 'admin' && (
              <Link
                to="/app/admin"
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white transition hover:bg-indigo-700"
              >
                <ShieldCheck className="h-4 w-4" /> Admin dashboard
              </Link>
            )}
          </div>

          <div className="mt-10 flex items-center justify-center gap-2 text-xs text-slate-400">
            <Avatar user={user} size="xs" />
            <span>
              Signed in as <span className="font-semibold text-slate-600 dark:text-slate-300">@{user?.username}</span>
            </span>
          </div>
        </div>
      </div>
    </>
  );
}
