# Chatly

Chatly is a full-stack, real-time chat application built with **React + TypeScript + Tailwind CSS** on the frontend and **Node.js + Express + Socket.IO + MongoDB** on the backend. It supports direct messages, group chats, rich media attachments, read receipts, typing indicators, notifications, contacts, blocking and reporting, profile/settings management, and an admin dashboard.

**Live deployment:** [chatly-nandkishor.vercel.app](https://chatly-nandkishor.vercel.app) · **API:** [chatly-api-nandkishor.onrender.com](https://chatly-api-nandkishor.onrender.com/api/health)

> **Security note:** Chatly does **not** implement end-to-end encryption. Messages are stored on the server (MongoDB) so they can be synced across devices.

---

## Table of contents

- [Features](#features)
- [Project structure](#project-structure)
- [Tech stack](#tech-stack)
- [Prerequisites](#prerequisites)
- [Quick start (local development)](#quick-start-local-development)
- [Environment variables](#environment-variables)
- [Database setup](#database-setup)
- [Admin account](#admin-account)
- [Email verification & password reset](#email-verification--password-reset)
- [File uploads](#file-uploads)
- [Tests](#tests)
- [API reference](#api-reference)
- [Socket.IO events](#socketio-events)
- [Security highlights](#security-highlights)
- [Deployment](#deployment)
- [Known limitations](#known-limitations)

---

## Features

### Messaging

- **Direct messages & group chats** with real-time delivery over Socket.IO.
- **Message actions:** reply, edit, delete (for everyone), forward to multiple conversations, react with emojis, copy text.
- **Attachments:** images, videos, audio and documents with client-side validation, upload progress, server-side magic-byte verification, and inline previews/downloads.
- **Delivery & read receipts:** sent / delivered / read ticks; read state tracked per participant.
- **Typing indicators** and **online / offline / last seen** presence with privacy masking.
- **Unread counters** per conversation and total, computed from per-participant `lastReadAt`.
- **In-conversation search** plus conversation/people search.
- **Pagination:** load older messages while preserving scroll position.
- **Reconnect-safe sending:** optimistic messages with client-generated IDs; server-side `clientId` deduplication prevents duplicates across socket retries, REST fallback and reconnects.
- **Chat controls:** pin, mute, archive, clear unread by reading, leave group.

### Groups

- Create groups with name, description, image and initial members.
- Admin/member roles: promote, demote, remove members, add members, edit group details.
- Shared message history for current members; group info panel with member list and shared media/files.

### Contacts & safety

- Add/remove contacts directly, search people by name, username or email (subject to their privacy setting).
- Block/unblock users: removes contacts both ways and prevents direct messages in both directions.
- Report users with a reason category and optional details; reports are reviewed in the admin panel.
- User profiles showing bio, presence, contact state and block state.

### Notifications

- Persistent notifications for offline direct messages and group activity.
- In-app notification center: mark one/all as read, delete, filter unread.
- Notification preferences (direct messages, groups, sound, browser push) with browser `Notification` permission request.
- Optional notification sound with test button; per-chat muting.

### Profile & settings

- Edit full name, username (uniqueness checked), bio and profile picture (upload or remove).
- Change password (signs out other sessions).
- Privacy controls: show online status, show last seen, send read receipts, allow search by email.
- Appearance: light / dark / system theme, persisted on the account and applied before first paint.
- Language preference (stored on the profile).
- Blocked users list with one-click unblock.
- Delete account (password confirmation, anonymizes profile, removes sessions and contacts).

### Admin panel

- Dashboard totals and a 7-day activity chart (messages and new users).
- User management: search/filter by status and role, paginate, suspend/unsuspend (immediately disconnects sockets and revokes sessions), promote/demote admins. Self-modification is blocked.
- Reports queue: filter by status (open / resolved / dismissed), view reporter, reported user and details, resolve or dismiss, paginate.

### UX

- Fully responsive: desktop sidebar layout, mobile bottom navigation, dedicated conversation view with a back button, slide-over details.
- Dark/light mode, loading skeletons, empty states, toasts, confirmation dialogs, accessible labels and keyboard-friendly forms.
- Landing page, registration, login (remember me), forgot/reset password, email verification, 404 page.

---

## Project structure

```text
chat-app/
├── client/                     # React + Vite + TypeScript + Tailwind frontend
│   ├── src/
│   │   ├── components/
│   │   │   ├── chat/           # ChatHeader, MessageList, MessageBubble, MessageInput, modals, InfoPanel, ConversationList
│   │   │   └── ui.tsx          # Shared UI primitives (Button, Input, Modal, Avatar, etc.)
│   │   ├── context/            # Auth, Socket, Chat, Theme, Toast providers
│   │   ├── lib/                # Axios client, helpers, i18n dictionary
│   │   ├── pages/              # Landing, auth pages, Dashboard, Conversation, Contacts, Notifications, Profile, Settings, Admin
│   │   ├── types/              # Shared TypeScript interfaces
│   │   ├── App.tsx             # Providers + routes
│   │   └── main.tsx
│   ├── vercel.json             # SPA rewrite for Vercel
│   └── .env.example
├── server/                     # Express + Socket.IO + MongoDB API
│   ├── src/
│   │   ├── config/             # env + database connection
│   │   ├── controllers/        # auth, user, contact, conversation, message, upload, notification, report, admin
│   │   ├── middleware/         # auth, validation, rate limits, upload, sanitisation, error handling
│   │   ├── models/             # User, Session, Conversation, Message, Contact, Notification, Report
│   │   ├── routes/             # /api/* route definitions
│   │   ├── services/           # business logic (messages, conversations, notifications, storage, email, bootstrap)
│   │   ├── sockets/            # Socket.IO server, authentication, presence tracking
│   │   ├── scripts/seedAdmin.js
│   │   └── index.js            # server entry point
│   ├── tests/api.test.js       # Integration test suite (node:test + supertest + mongodb-memory-server)
│   └── .env.example
├── .gitignore
└── README.md
```

---

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, React Router, Axios, Socket.IO client, lucide-react |
| Backend | Node.js (>= 20, ESM), Express 4, Socket.IO 4, Mongoose 8, JWT, bcryptjs, Zod, Multer, Nodemailer |
| Database | MongoDB (local or MongoDB Atlas) |
| Storage | Local disk (development / single server) or Cloudinary |
| Security | Helmet, CORS allow-list, express-rate-limit, Zod validation, upload extension + magic-byte checks |
| Tests | `node:test`, Supertest, `mongodb-memory-server`, `socket.io-client` |

---

## Prerequisites

- **Node.js 20+** and npm
- **MongoDB** — either a local MongoDB server or a free MongoDB Atlas cluster
- (Optional) SMTP credentials for real emails (e.g. Mailtrap, SendGrid, Gmail app password)
- (Optional) A Cloudinary account if you prefer cloud uploads over local disk

---

## Quick start (local development)

### 1. Backend

```bash
cd server
npm install
cp .env.example .env        # Windows PowerShell: Copy-Item .env.example .env
```

Edit `server/.env`:

```env
NODE_ENV=development
PORT=5000
CLIENT_URL=http://localhost:5173
MONGO_URI=mongodb://127.0.0.1:27017/chatly
JWT_SECRET=replace-with-a-long-random-secret-at-least-32-characters
```

`JWT_SECRET` is only required to be strong (32+ chars) when `NODE_ENV=production`. In development a throwaway default is used, but it is recommended to set a real secret anyway.

Start the API:

```bash
npm run dev        # node --watch src/index.js, listens on http://localhost:5000
```

Check it is alive:

```bash
curl http://localhost:5000/api/health
```

### 2. Frontend

```bash
cd client
npm install
npm run dev        # Vite dev server on http://localhost:5173
```

The Vite dev server proxies `/api`, `/uploads` and `/socket.io` (WebSockets included) to `http://localhost:5000`, so the default `.env` (empty `VITE_API_URL`) works without extra configuration.

Open **http://localhost:5173**.

---

## Environment variables

### `server/.env`

| Variable | Default | Description |
| --- | --- | --- |
| `NODE_ENV` | `development` | `development`, `production` or `test`. Production enables strict config checks. |
| `PORT` | `5000` | HTTP / Socket.IO port. |
| `CLIENT_URL` | `http://localhost:5173` | Comma-separated list of allowed frontend origins (CORS + emitted links use the first). |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/chatly` | MongoDB connection string. |
| `JWT_SECRET` | dev-only fallback | Signing secret. **Required in production**, at least 32 characters. Generate with `openssl rand -hex 32` or `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. |
| `SESSION_DAYS` | `1` | Normal session lifetime in days. |
| `REMEMBER_SESSION_DAYS` | `30` | "Remember me" session lifetime in days. |
| `SMTP_HOST` | _(empty)_ | SMTP server host. When empty, emails are not sent; links are logged and (in non-production) exposed via `devLinks` / server logs. |
| `SMTP_PORT` | `587` | SMTP port. |
| `SMTP_SECURE` | `false` | `true` for implicit TLS (usually port 465). |
| `SMTP_USER` / `SMTP_PASS` | _(empty)_ | SMTP credentials. |
| `EMAIL_FROM` | `Chatly <no-reply@chatly.local>` | Sender address. |
| `STORAGE_DRIVER` | `local` | `local` or `cloudinary`. |
| `UPLOAD_DIR` | `server/uploads` | Local upload directory (used when `STORAGE_DRIVER=local`). |
| `MAX_UPLOAD_MB` | `25` | Maximum upload size in MB. |
| `CLOUDINARY_CLOUD_NAME` | _(empty)_ | Required when `STORAGE_DRIVER=cloudinary`. |
| `CLOUDINARY_API_KEY` | _(empty)_ | Required when `STORAGE_DRIVER=cloudinary`. |
| `CLOUDINARY_API_SECRET` | _(empty)_ | Required when `STORAGE_DRIVER=cloudinary`. |
| `ADMIN_EMAIL` | _(empty)_ | If set with `ADMIN_PASSWORD`, an admin account is created/promoted on startup. |
| `ADMIN_PASSWORD` | _(empty)_ | Admin password (min 8 chars recommended; store securely). |
| `ADMIN_USERNAME` | `admin` | Admin username. |
| `ADMIN_FULL_NAME` | `Chatly Admin` | Admin display name. |

### `client/.env`

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_API_URL` | _(empty)_ | Origin of the backend API, without trailing slash (e.g. `https://chatly-api.onrender.com`). Leave empty in development to use the Vite proxy. When set, the client calls `${VITE_API_URL}/api/...`, loads uploads from `${VITE_API_URL}/uploads/...` (or absolute Cloudinary URLs), and connects Socket.IO to that origin. |

---

## Database setup

### Option A — Local MongoDB

1. Install MongoDB Community Server (or run it with Docker):
   ```bash
   docker run -d --name chatly-mongo -p 27017:27017 mongo:7
   ```
2. Use `MONGO_URI=mongodb://127.0.0.1:27017/chatly` in `server/.env`.
3. No manual migrations are needed — Mongoose creates collections and indexes on first use.

### Option B — MongoDB Atlas (recommended for deployment)

1. Create a free cluster at [mongodb.com/atlas](https://www.mongodb.com/atlas).
2. Add a database user and allow network access from your server (or `0.0.0.0/0` if your host has no static IP).
3. Copy the driver connection string and set the database name:
   ```env
   MONGO_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/chatly?retryWrites=true&w=majority
   ```

---

## Admin account

The admin role is stored on the user document. You can create the first admin in either of these ways:

**Option 1 — bootstrap via environment variables**

Set `ADMIN_EMAIL`, `ADMIN_PASSWORD`, optionally `ADMIN_USERNAME` / `ADMIN_FULL_NAME` in `server/.env`, then start the server (or run the seed script):

```bash
cd server
npm run seed:admin
```

If a user with that email already exists it is promoted to `admin` and its password/username are updated to match the env values.

**Option 2 — promote in the database**

Register normally in the app, then update the user document:

```js
db.users.updateOne({ email: "you@example.com" }, { $set: { role: "admin" } })
```

Sign out and back in (or refresh) and the **Admin** link appears in the sidebar and profile page. Admins can promote/demote other users from the admin panel, but cannot suspend or change the role of their own account.

---

## Email verification & password reset

- **With SMTP configured:** verification and password-reset emails are sent with Nodemailer.
- **Without SMTP (development):** no email is sent. Links are printed in the server console (`[email:dev] ...`) and returned as `devLinks` in the API response **only when `NODE_ENV !== 'production'`**. After registration the UI follows the returned verification link directly to `/verify-email?token=...` so the account is verified in one step; on the Verify Email page and Forgot Password page the resend/submit actions display the link so the flows can be completed locally.
- In production, `devLinks` is never returned. If email is not configured there, verification and reset links are only written to the server log.

The verification link opens `/verify-email?token=...`; the reset link opens `/reset-password?token=...`.

---

## File uploads

- Allowed types are validated on the client and again on the server using the file extension allow-list and magic-byte inspection (`file-type`). Disallowed or spoofed files are rejected.
- Maximum size is controlled by `MAX_UPLOAD_MB` (default 25 MB) — the client uses the same default.
- **Local driver (`STORAGE_DRIVER=local`):** files are saved under `UPLOAD_DIR` (default `server/uploads`) and served by the API at `/uploads/...`. The folder is created automatically and is git-ignored. This is fine for development, but on ephemeral hosts (Render free tier, Heroku, etc.) files disappear on redeploy/restart.
- **Cloudinary (`STORAGE_DRIVER=cloudinary`):** files are uploaded to Cloudinary and the returned secure URL is stored. Use this for production, or attach a persistent disk to your server.

---

## Tests

The backend has an integration test suite covering auth, users/settings/search, uploads, contacts/blocking/reports, direct conversations, messages (edit/delete/react/search/forward/pagination), realtime events (presence, typing, delivered, read, dedupe), offline notifications, groups, admin actions and account deletion.

```bash
cd server
npm test
```

The suite uses `mongodb-memory-server`. On a machine where it has not run before, the first test run downloads a MongoDB binary (~80 MB) into `server/node_modules/.cache/mongodb-memory-server/` (or `MONGOMS_DOWNLOAD_DIR` if set), so it needs internet access once. If the download is blocked, point `MONGOMS_SYSTEM_BINARY` at an existing `mongod` executable or set `MONGOMS_DOWNLOAD_DIR` to a pre-populated cache folder.

Client type-check and production build:

```bash
cd client
npm run typecheck
npm run build
```

---

## API reference

Base URL: `http://localhost:5000/api`. All routes except `/health`, `/auth/register`, `/auth/login`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/verify-email` require `Authorization: Bearer <token>`.

Responses are JSON. Errors use `{ "error": "message" }` (or validation details) with an appropriate HTTP status code.

### Auth — `/api/auth`

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/register` | Create account `{ fullName, username, email, password, confirmPassword }` → `{ token, user, message, devLinks? }` |
| `POST` | `/login` | `{ email, password, remember? }` → `{ token, user, message }` |
| `POST` | `/logout` | Revokes the current session |
| `GET` | `/me` | Current user profile |
| `POST` | `/forgot-password` | `{ email }` → always a generic message; `devLinks.resetUrl` in dev when SMTP is off |
| `POST` | `/reset-password` | `{ token, password, confirmPassword }` — revokes all sessions |
| `POST` | `/verify-email` | `{ token }` |
| `POST` | `/resend-verification` | Resend verification email for the signed-in user |

### Users — `/api/users`

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/search?q=&limit=` | Search active users by name / username / email (min 2 chars) |
| `GET` | `/me` | Get own profile |
| `PATCH` | `/me` | Update `{ fullName?, username?, bio?, profilePicture? }` |
| `PATCH` | `/me/password` | `{ currentPassword, newPassword, confirmPassword }` |
| `PATCH` | `/me/settings` | Update `{ theme?, language?, notifications?, privacy? }` |
| `POST` | `/me/avatar` | `multipart/form-data` field `file` (image) |
| `DELETE` | `/me` | Delete account `{ password }` |
| `GET` | `/blocked` | List blocked users |
| `GET` | `/:id` | Public profile of a user (includes `isContact`, `isBlockedByMe`) |
| `POST` | `/:id/block` | Block a user |
| `DELETE` | `/:id/block` | Unblock a user |

### Contacts — `/api/contacts`

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/` | List contacts |
| `POST` | `/` | Add contact `{ contactId }` |
| `DELETE` | `/:contactId` | Remove contact |

### Conversations — `/api/conversations`

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/` | List conversations with last message, unread count and per-user settings |
| `POST` | `/` | Create DM `{ isGroup: false, userId }` (returns existing DM if present) or group `{ isGroup: true, groupName, memberIds[], groupDescription?, groupImage? }` |
| `GET` | `/:id` | Get one conversation |
| `PATCH` | `/:id` | Update group `{ groupName?, groupDescription?, groupImage? }` (group admin) |
| `PATCH` | `/:id/settings` | Update own settings `{ muted?, archived?, pinned? }` |
| `POST` | `/:id/members` | Add members `{ userIds[] }` (group admin) |
| `DELETE` | `/:id/members/:userId` | Remove a member (group admin) |
| `PATCH` | `/:id/members/:userId` | Change member role `{ role: 'admin' \| 'member' }` (group admin) |
| `POST` | `/:id/leave` | Leave a group |
| `GET` | `/:id/messages?cursor=&limit=` | Cursor-paginated message history |
| `POST` | `/:id/messages` | Send message via REST `{ content?, messageType?, attachment?, attachmentUrl?, replyTo?, clientId? }` |

### Messages — `/api/messages`

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/search?q=&conversationId=&limit=` | Search messages in conversations the user belongs to |
| `PATCH` | `/:id` | Edit own text message `{ content }` |
| `DELETE` | `/:id` | Delete own message (or any message in a group you admin) |
| `POST` | `/:id/reactions` | Toggle reaction `{ emoji }` |
| `POST` | `/:id/forward` | Forward to conversations `{ conversationIds[] }` |

### Uploads — `/api/uploads`

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/` | `multipart/form-data` field `file` → `{ file: { url, publicId, name, size, mimeType, kind, messageType } }` |

### Notifications — `/api/notifications`

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/?page=&limit=` | List notifications with unread count and pagination |
| `POST` | `/read-all` | Mark all as read |
| `PATCH` | `/:id/read` | Mark one as read |
| `DELETE` | `/:id` | Delete a notification |

### Reports — `/api/reports`

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/` | Submit report `{ reportedUserId, reason, details?, conversationId? }` |

`reason` is one of `spam`, `harassment`, `inappropriate`, `impersonation`, `scam`, `other`.

### Admin — `/api/admin` (requires `role: "admin"`)

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/stats` | Totals + 7-day daily series |
| `GET` | `/users?q=&status=&role=&page=&limit=` | Paginated user list |
| `PATCH` | `/users/:id` | `{ accountStatus?: 'active' \| 'suspended', role?: 'user' \| 'admin' }` |
| `GET` | `/reports?status=&page=&limit=` | Paginated reports |
| `PATCH` | `/reports/:id` | `{ status: 'resolved' \| 'dismissed' }` |

### Health

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | `{ status: 'ok', service: 'chatly-api', time, uptime }` |

---

## Socket.IO events

Connection URL: backend origin. Authenticate with `auth: { token }` (JWT). Invalid tokens receive `connect_error` with message `unauthorized`; suspended accounts receive `account_suspended`. The client listens for `chatly:unauthorized` and clears the local session.

### Client → server

| Event | Payload | Notes |
| --- | --- | --- |
| `conversation:join` | `{ conversationId }` | Join a conversation room (also joined automatically for all memberships on connect). |
| `message:send` | `{ conversationId, content?, messageType?, attachment?, replyTo?, clientId? }` | Acknowledged with `{ ok: true, message }` or `{ ok: false, error }`. `clientId` makes retries idempotent. |
| `message:read` | `{ conversationId }` | Marks conversation read up to now; ack `{ ok, readAt }`. |
| `typing` | `{ conversationId, isTyping }` | Broadcast to other participants. |

The REST endpoint `POST /api/conversations/:id/messages` performs the same send logic if the socket is unavailable. The client tries the socket with an 8-second timeout and falls back to REST on failure, reusing the same `clientId` so the server deduplicates.

### Server → client

| Event | Payload | Notes |
| --- | --- | --- |
| `presence:update` | `{ userId, online, lastSeen }` | Masked per the user's privacy settings. |
| `message:new` | `{ message }` | New message in a conversation the user belongs to. |
| `message:updated` | `{ message }` | Edited content, reactions or other updates. |
| `message:deleted` | `{ message }` | Tombstone for a deleted message. |
| `messages:delivered` | `{ conversationId, messageIds, userId, deliveredAt? }` | Messages delivered to a recipient. |
| `message:read` | `{ conversationId, userId, readAt, messageIds? }` | Receipts updated. |
| `typing:update` | `{ conversationId, user, isTyping }` | Typing indicator. |
| `notification:new` | `{ notification }` | New in-app notification (offline message, group event, etc.). |
| `conversation:new` | `{ conversation }` | A conversation was created involving the user (e.g. added to a group or a new DM). |
| `conversation:refresh` | `{ conversation }` | Conversation metadata changed (last message, members, unread, etc.). |
| `conversation:removed` | `{ conversationId }` | User was removed from / left a group, or conversation deleted. |
| `conversation:settings` | `{ conversationId, settings }` | Per-user conversation preferences updated on another device. |

---

## Security highlights

- Passwords hashed with **bcrypt**; password hash and token hashes are never returned by the API.
- **JWT sessions** are backed by a `Session` collection: logout and password changes revoke sessions server-side; suspended accounts' sessions are deleted and sockets disconnected.
- **Email verification** and **password reset** tokens are random, stored only as hashes, and time-limited (24 h / 1 h).
- **Rate limiting** on auth, uploads and message sending; **Helmet** security headers; strict **CORS** allow-list from `CLIENT_URL`.
- **Zod** request validation for params, query and body; MongoDB input sanitisation middleware; regex escaping for user search.
- **Upload validation:** extension allow-list plus magic-byte detection; uploads served with safe content handling.
- Blocking is enforced on both REST and Socket.IO send paths.
- Admin routes are guarded by `requireAuth` + `requireAdmin`; admins cannot suspend or change the role of their own account.
- In production, `devLinks` (verification/reset URLs) are never returned by the API.
- Never commit `server/.env` or `client/.env`; only `.env.example` files belong in version control.

---

## Deployment

The app deploys cleanly as a **static frontend (Vercel / Netlify / any static host)** plus a **long-running Node server (Render / Railway / Fly.io / VPS)** and **MongoDB Atlas**. Socket.IO requires a host that supports WebSockets and long-lived connections (not serverless functions).

### 1. Database (MongoDB Atlas)

1. Create a cluster on MongoDB Atlas and a database user.
2. Allow network access from your backend host.
3. Copy the connection string for `MONGO_URI`.

### 2. Backend (Render example)

1. Push this repository to GitHub.
2. In Render, create a **New → Web Service** from the repo.
   - Root directory: `server`
   - Build command: `npm ci` (or `npm install`)
   - Start command: `npm start`
   - Health check path: `/api/health`
3. Set environment variables:

   ```env
   NODE_ENV=production
   PORT=10000                      # or leave unset if the platform injects PORT
   CLIENT_URL=https://your-frontend.vercel.app
   MONGO_URI=mongodb+srv://...
   JWT_SECRET=<32+ random characters>
   STORAGE_DRIVER=cloudinary       # recommended on ephemeral hosts
   CLOUDINARY_CLOUD_NAME=...
   CLOUDINARY_API_KEY=...
   CLOUDINARY_API_SECRET=...
   SMTP_HOST=...
   SMTP_PORT=587
   SMTP_SECURE=false
   SMTP_USER=...
   SMTP_PASS=...
   EMAIL_FROM=Chatly <no-reply@yourdomain.com>
   ADMIN_EMAIL=you@example.com
   ADMIN_PASSWORD=<strong password>
   ```

   If you prefer local-disk uploads, attach a **persistent disk** and set `UPLOAD_DIR` to a path on that disk (e.g. `/var/data/uploads`); otherwise uploaded files will vanish on restart/redeploy.

4. Deploy and note the public URL, e.g. `https://chatly-api.onrender.com`. Verify `https://chatly-api.onrender.com/api/health`.

> **Single instance:** presence and Socket.IO rooms are held in memory. Run a single server instance (or add a Socket.IO Redis adapter and shared presence store before scaling horizontally).

### 3. Frontend (Vercel example)

1. Import the same repository in Vercel.
2. Configure:
   - Root directory: `client`
   - Framework preset: **Vite**
   - Build command: `npm run build`
   - Output directory: `dist`
3. Add environment variable:
   ```env
   VITE_API_URL=https://chatly-api.onrender.com
   ```
4. Deploy. `client/vercel.json` contains the SPA rewrite so client-side routes such as `/app/c/...` and `/login` work on refresh.
5. Update the backend's `CLIENT_URL` to your final frontend URL (e.g. `https://chatly.vercel.app`) and redeploy/restart the backend so CORS and email links use it. Multiple origins can be comma-separated.

### Deploying the frontend to other static hosts

Run `npm run build` in `client/` and serve `dist/` with an SPA fallback to `index.html`, setting `VITE_API_URL` at build time. Netlify: add a `_redirects` file containing `/* /index.html 200`, or configure an equivalent rewrite.

### Production checklist

- [ ] `JWT_SECRET` is 32+ random characters (not the example value).
- [ ] `NODE_ENV=production` and `CLIENT_URL` matches the deployed frontend origin(s).
- [ ] `MONGO_URI` points to a persistent database with authentication enabled.
- [ ] SMTP is configured so verification/reset emails actually send.
- [ ] Admin bootstrap credentials are set once; consider removing `ADMIN_PASSWORD` after the admin exists (the account is only updated on startup/seed when both env vars are present).
- [ ] `STORAGE_DRIVER=cloudinary` or a persistent disk is configured for uploads.
- [ ] HTTPS is enabled (hosting providers terminate TLS for you) so browser notifications, secure cookies/storage and WebSockets work smoothly.

---

## Known limitations

- **No end-to-end encryption.** Messages are stored in plain text in MongoDB and transmitted over HTTPS/WSS in production.
- **Google / social login is not implemented.** Only email + password authentication is available.
- **Single-instance realtime:** Socket.IO rooms, presence and rate limit counters are in-process. Horizontal scaling would need the Socket.IO Redis adapter and a shared presence/rate-limit store.
- **Language preference** is stored per user and available in the i18n dictionary, but the interface copy is currently English-only; selecting another language saves the preference without translating all screens yet.
- **Push notifications** are in-browser notifications (while a Chatly tab is open and permission is granted), not Web Push / service-worker notifications when the browser is fully closed.
- **Local disk uploads** are not suitable for ephemeral hosting; use Cloudinary or a persistent volume.
- **Admin bootstrap via env:** if `ADMIN_EMAIL` and `ADMIN_PASSWORD` remain set, the admin account's password is reset to `ADMIN_PASSWORD` on every startup; unset them after first boot if you want to manage the password in-app.
- UI strings and documentation are in English.
