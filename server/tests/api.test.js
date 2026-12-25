import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import request from 'supertest';
import { io as ioClient } from 'socket.io-client';

const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chatly-test-uploads-'));
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-signing-1234567890';
process.env.UPLOAD_DIR = uploadDir;
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.STORAGE_DRIVER = 'local';

const { MongoMemoryServer } = await import('mongodb-memory-server');
const mongoose = (await import('mongoose')).default;
const { createApp } = await import('../src/app.js');
const { initSocket } = await import('../src/sockets/index.js');
const { User } = await import('../src/models/User.js');
const { Report } = await import('../src/models/Report.js');
const { presence } = await import('../src/sockets/state.js');

let mongod;
let app;
let server;
let ioServer;
let baseUrl;
let ioUrl;

const auth = (token) => ({ Authorization: `Bearer ${token}` });
const sockets = [];
const state = {};

// 1x1 transparent PNG
const PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
);

function connectSocket(token) {
  return new Promise((resolve, reject) => {
    const socket = ioClient(ioUrl, { auth: { token }, transports: ['websocket'], reconnection: false, forceNew: true });
    sockets.push(socket);
    const timer = setTimeout(() => reject(new Error('socket connect timeout')), 8000);
    socket.on('connect', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.on('connect_error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function waitFor(socket, event, predicate = () => true, timeout = 6000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timed out waiting for "${event}"`));
    }, timeout);
    function handler(payload) {
      try {
        if (!predicate(payload)) return;
        clearTimeout(timer);
        socket.off(event, handler);
        resolve(payload);
      } catch (err) {
        clearTimeout(timer);
        socket.off(event, handler);
        reject(err);
      }
    }
    socket.on(event, handler);
  });
}

function emitAck(socket, event, payload) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`ack timeout for ${event}`)), 6000);
    socket.emit(event, payload, (res) => {
      clearTimeout(timer);
      resolve(res);
    });
  });
}

async function registerUser({ fullName, username, email, password = 'Password123' }) {
  const res = await request(app).post('/api/auth/register').send({ fullName, username, email, password, confirmPassword: password });
  assert.equal(res.status, 201, `register failed: ${JSON.stringify(res.body)}`);
  return res.body;
}

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri('chatly-test'));

  app = createApp();
  server = http.createServer(app);
  ioServer = initSocket(server);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
  ioUrl = baseUrl;
});

after(async () => {
  for (const s of sockets) s.disconnect();
  ioServer?.close();
  await new Promise((resolve) => server?.close(resolve));
  presence.clear();
  await mongoose.disconnect();
  await mongod?.stop();
  fs.rmSync(uploadDir, { recursive: true, force: true });
});

/* ───────────────────────────── Health & Auth ───────────────────────────── */

test('health endpoint responds', async () => {
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'ok');
});

test('registration validates input', async () => {
  const mismatch = await request(app).post('/api/auth/register').send({
    fullName: 'Test User', username: 'testuser', email: 'test@example.com', password: 'Password123', confirmPassword: 'Password124',
  });
  assert.equal(mismatch.status, 400);
  assert.match(mismatch.body.message, /Passwords do not match/i);

  const weak = await request(app).post('/api/auth/register').send({
    fullName: 'Test User', username: 'testuser', email: 'test@example.com', password: 'short', confirmPassword: 'short',
  });
  assert.equal(weak.status, 400);

  const badEmail = await request(app).post('/api/auth/register').send({
    fullName: 'Test User', username: 'testuser', email: 'not-an-email', password: 'Password123', confirmPassword: 'Password123',
  });
  assert.equal(badEmail.status, 400);

  const badUsername = await request(app).post('/api/auth/register').send({
    fullName: 'Test User', username: 'bad name!', email: 'test@example.com', password: 'Password123', confirmPassword: 'Password123',
  });
  assert.equal(badUsername.status, 400);
});

test('register, duplicate protection, login, verify email and logout', async () => {
  const alice = await registerUser({ fullName: 'Alice Anderson', username: 'alice', email: 'alice@example.com' });
  assert.ok(alice.token);
  assert.equal(alice.user.emailVerified, false);
  assert.ok(alice.devLinks?.verificationUrl, 'dev verification link should be returned in test/dev mode');
  assert.equal(alice.user.passwordHash, undefined);

  const dupEmail = await request(app).post('/api/auth/register').send({
    fullName: 'Someone Else', username: 'someoneelse', email: 'alice@example.com', password: 'Password123', confirmPassword: 'Password123',
  });
  assert.equal(dupEmail.status, 409);

  const dupUsername = await request(app).post('/api/auth/register').send({
    fullName: 'Someone Else', username: 'alice', email: 'another@example.com', password: 'Password123', confirmPassword: 'Password123',
  });
  assert.equal(dupUsername.status, 409);

  // Verify email using the token from the dev link
  const verifyToken = new URL(alice.devLinks.verificationUrl).searchParams.get('token');
  const verify = await request(app).post('/api/auth/verify-email').send({ token: 'x'.repeat(64) });
  assert.equal(verify.status, 400);
  const verified = await request(app).post('/api/auth/verify-email').send({ token: verifyToken });
  assert.equal(verified.status, 200);
  assert.equal(verified.body.user.emailVerified, true);

  // Invalid + valid login
  const wrong = await request(app).post('/api/auth/login').send({ email: 'alice@example.com', password: 'WrongPass123' });
  assert.equal(wrong.status, 401);
  const login = await request(app).post('/api/auth/login').send({ email: 'alice@example.com', password: 'Password123', remember: true });
  assert.equal(login.status, 200);
  assert.ok(login.body.token);
  assert.equal(login.body.user.emailVerified, true);

  const me = await request(app).get('/api/auth/me').set(auth(login.body.token));
  assert.equal(me.status, 200);
  assert.equal(me.body.user.username, 'alice');

  const unknownToken = await request(app).get('/api/auth/me').set(auth('invalid.token.value'));
  assert.equal(unknownToken.status, 401);

  // Logout invalidates the session token
  const logout = await request(app).post('/api/auth/logout').set(auth(login.body.token));
  assert.equal(logout.status, 200);
  const afterLogout = await request(app).get('/api/auth/me').set(auth(login.body.token));
  assert.equal(afterLogout.status, 401);

  state.alice = alice;
});

test('forgot password and reset password flow', async () => {
  const forgot = await request(app).post('/api/auth/forgot-password').send({ email: 'alice@example.com' });
  assert.equal(forgot.status, 200);
  assert.ok(forgot.body.devLinks?.resetUrl);

  const unknown = await request(app).post('/api/auth/forgot-password').send({ email: 'nobody@example.com' });
  assert.equal(unknown.status, 200);
  assert.equal(unknown.body.devLinks, undefined);

  const resetToken = new URL(forgot.body.devLinks.resetUrl).searchParams.get('token');
  const badReset = await request(app).post('/api/auth/reset-password').send({ token: 'a'.repeat(64), password: 'NewPassword123', confirmPassword: 'NewPassword123' });
  assert.equal(badReset.status, 400);

  const reset = await request(app).post('/api/auth/reset-password').send({ token: resetToken, password: 'NewPassword123', confirmPassword: 'NewPassword123' });
  assert.equal(reset.status, 200);

  // Token is single-use
  const reuse = await request(app).post('/api/auth/reset-password').send({ token: resetToken, password: 'AnotherPass123', confirmPassword: 'AnotherPass123' });
  assert.equal(reuse.status, 400);

  const oldLogin = await request(app).post('/api/auth/login').send({ email: 'alice@example.com', password: 'Password123' });
  assert.equal(oldLogin.status, 401);
  const newLogin = await request(app).post('/api/auth/login').send({ email: 'alice@example.com', password: 'NewPassword123' });
  assert.equal(newLogin.status, 200);
  state.alice = { token: newLogin.body.token, user: newLogin.body.user };
});

/* ───────────────────────────── Users, Contacts, Blocking ───────────────────────────── */

test('register remaining test users', async () => {
  state.bob = await registerUser({ fullName: 'Bob Builder', username: 'bob', email: 'bob@example.com' });
  state.carol = await registerUser({ fullName: 'Carol Chen', username: 'carol', email: 'carol@example.com' });
  state.dave = await registerUser({ fullName: 'Dave Davis', username: 'dave', email: 'dave@example.com' });
  const loginAlice = await request(app).post('/api/auth/login').send({ email: 'alice@example.com', password: 'NewPassword123' });
  state.alice = { token: loginAlice.body.token, user: loginAlice.body.user };
});

test('profile update, settings, search and privacy', async () => {
  const update = await request(app).patch('/api/users/me').set(auth(state.alice.token)).send({ bio: 'Hello from Alice', fullName: 'Alice A.' });
  assert.equal(update.status, 200);
  assert.equal(update.body.user.bio, 'Hello from Alice');
  assert.equal(update.body.user.fullName, 'Alice A.');

  const taken = await request(app).patch('/api/users/me').set(auth(state.alice.token)).send({ username: 'bob' });
  assert.equal(taken.status, 409);

  const settings = await request(app)
    .patch('/api/users/me/settings')
    .set(auth(state.alice.token))
    .send({ theme: 'dark', notifications: { sound: false }, privacy: { readReceipts: true } });
  assert.equal(settings.status, 200);
  assert.equal(settings.body.user.settings.theme, 'dark');
  assert.equal(settings.body.user.settings.notifications.sound, false);
  assert.equal(settings.body.user.settings.notifications.messages, true);

  const searchByUsername = await request(app).get('/api/users/search?q=bob').set(auth(state.alice.token));
  assert.equal(searchByUsername.status, 200);
  assert.ok(searchByUsername.body.users.some((u) => u.username === 'bob'));
  assert.equal(searchByUsername.body.users[0].email, undefined, 'email must not leak in search results');

  const searchByEmail = await request(app).get('/api/users/search?q=carol@example.com').set(auth(state.alice.token));
  assert.ok(searchByEmail.body.users.some((u) => u.username === 'carol'));

  // Carol disables email search -> Alice can no longer find her by email
  const privacy = await request(app).patch('/api/users/me/settings').set(auth(state.carol.token)).send({ privacy: { allowSearchByEmail: false } });
  assert.equal(privacy.status, 200);
  const hiddenByEmail = await request(app).get('/api/users/search?q=carol@example.com').set(auth(state.alice.token));
  assert.equal(hiddenByEmail.body.users.some((u) => u.username === 'carol'), false);
  const stillByUsername = await request(app).get('/api/users/search?q=carol').set(auth(state.alice.token));
  assert.ok(stillByUsername.body.users.some((u) => u.username === 'carol'));

  // Reset theme back to light for later tests
  await request(app).patch('/api/users/me/settings').set(auth(state.alice.token)).send({ theme: 'light' });

  const profile = await request(app).get(`/api/users/${state.bob.user._id}`).set(auth(state.alice.token));
  assert.equal(profile.status, 200);
  assert.equal(profile.body.user.username, 'bob');

  const noAuth = await request(app).get('/api/users/me');
  assert.equal(noAuth.status, 401);
});

test('profile picture upload and settings privacy validation', async () => {
  const avatar = await request(app)
    .post('/api/users/me/avatar')
    .set(auth(state.alice.token))
    .attach('file', PNG_BUFFER, { filename: 'avatar.png', contentType: 'image/png' });
  assert.equal(avatar.status, 200, JSON.stringify(avatar.body));
  assert.match(avatar.body.profilePicture, /^\/uploads\/avatars\//);

  const badSettings = await request(app).patch('/api/users/me/settings').set(auth(state.alice.token)).send({ theme: 'neon' });
  assert.equal(badSettings.status, 400);
});

test('contacts, blocking and reporting', async () => {
  const add = await request(app).post('/api/contacts').set(auth(state.alice.token)).send({ contactId: state.bob.user._id });
  assert.equal(add.status, 201);
  const list = await request(app).get('/api/contacts').set(auth(state.alice.token));
  assert.equal(list.status, 200);
  assert.equal(list.body.contacts.length, 1);
  assert.equal(list.body.contacts[0].username, 'bob');

  // Duplicate add is idempotent
  const addAgain = await request(app).post('/api/contacts').set(auth(state.alice.token)).send({ contactId: state.bob.user._id });
  assert.equal(addAgain.status, 200);

  const remove = await request(app).delete(`/api/contacts/${state.bob.user._id}`).set(auth(state.alice.token));
  assert.equal(remove.status, 200);
  const empty = await request(app).get('/api/contacts').set(auth(state.alice.token));
  assert.equal(empty.body.contacts.length, 0);

  // Block Bob -> cannot start a DM
  const block = await request(app).post(`/api/users/${state.bob.user._id}/block`).set(auth(state.alice.token));
  assert.equal(block.status, 200);
  const blockedList = await request(app).get('/api/users/blocked').set(auth(state.alice.token));
  assert.equal(blockedList.body.users.length, 1);

  const dmBlocked = await request(app).post('/api/conversations').set(auth(state.alice.token)).send({ isGroup: false, userId: state.bob.user._id });
  assert.equal(dmBlocked.status, 403);

  const unblock = await request(app).delete(`/api/users/${state.bob.user._id}/block`).set(auth(state.alice.token));
  assert.equal(unblock.status, 200);

  // Report Carol
  const report = await request(app).post('/api/reports').set(auth(state.bob.token)).send({ reportedUserId: state.carol.user._id, reason: 'spam', details: 'Sending unwanted links' });
  assert.equal(report.status, 201);
  state.reportId = report.body.report._id;
});

/* ───────────────────────────── Direct messages ───────────────────────────── */

test('direct conversation: create, dedupe, permissions', async () => {
  const created = await request(app).post('/api/conversations').set(auth(state.alice.token)).send({ isGroup: false, userId: state.bob.user._id });
  assert.equal(created.status, 201);
  const conv = created.body.conversation;
  assert.equal(conv.isGroup, false);
  assert.equal(conv.otherUser.username, 'bob');
  assert.equal(conv.unreadCount, 0);
  state.dmId = conv._id;

  const again = await request(app).post('/api/conversations').set(auth(state.alice.token)).send({ isGroup: false, userId: state.bob.user._id });
  assert.equal(again.status, 200);
  assert.equal(again.body.conversation._id, state.dmId);

  const fromBob = await request(app).post('/api/conversations').set(auth(state.bob.token)).send({ isGroup: false, userId: state.alice.user._id });
  assert.equal(fromBob.body.conversation._id, state.dmId);

  const self = await request(app).post('/api/conversations').set(auth(state.alice.token)).send({ isGroup: false, userId: state.alice.user._id });
  assert.equal(self.status, 400);

  const outsider = await request(app).get(`/api/conversations/${state.dmId}`).set(auth(state.carol.token));
  assert.equal(outsider.status, 404);
  const outsiderMsgs = await request(app).get(`/api/conversations/${state.dmId}/messages`).set(auth(state.carol.token));
  assert.equal(outsiderMsgs.status, 404);
});

test('messages: send, paginate, edit, reply, react, search, forward, delete', async () => {
  const send = (text, extra = {}) =>
    request(app).post(`/api/conversations/${state.dmId}/messages`).set(auth(state.alice.token)).send({ content: text, ...extra });

  const m1 = await send('Hello Bob!');
  assert.equal(m1.status, 201, JSON.stringify(m1.body));
  assert.equal(m1.body.message.content, 'Hello Bob!');
  assert.equal(m1.body.message.senderId.username, 'alice');
  state.msg1 = m1.body.message;

  const empty = await send('   ');
  assert.equal(empty.status, 400);

  // clientId idempotency
  const c1 = await send('Same message', { clientId: 'client-abc-1' });
  const c2 = await send('Same message retry', { clientId: 'client-abc-1' });
  assert.equal(c1.body.message._id, c2.body.message._id);

  for (let i = 1; i <= 5; i += 1) await send(`Bulk message ${i}`);

  // Reply to the first message
  const reply = await send('This is a reply', { replyTo: state.msg1._id });
  assert.equal(reply.status, 201);
  assert.equal(reply.body.message.replyTo._id, state.msg1._id);
  assert.equal(reply.body.message.replyTo.content, 'Hello Bob!');
  state.replyMsg = reply.body.message;

  // Bob cannot edit Alice's message
  const forbiddenEdit = await request(app).patch(`/api/messages/${state.msg1._id}`).set(auth(state.bob.token)).send({ content: 'hacked' });
  assert.equal(forbiddenEdit.status, 403);

  // Alice edits her message
  const edited = await request(app).patch(`/api/messages/${state.msg1._id}`).set(auth(state.alice.token)).send({ content: 'Hello Bob (edited)' });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.message.content, 'Hello Bob (edited)');
  assert.ok(edited.body.message.editedAt);

  // Bob reacts
  const reacted = await request(app).post(`/api/messages/${state.msg1._id}/reactions`).set(auth(state.bob.token)).send({ emoji: '👍' });
  assert.equal(reacted.status, 200);
  assert.equal(reacted.body.message.reactions[0].emoji, '👍');
  assert.deepEqual(reacted.body.message.reactions[0].users, [state.bob.user._id]);

  // Toggling removes the reaction
  const unreacted = await request(app).post(`/api/messages/${state.msg1._id}/reactions`).set(auth(state.bob.token)).send({ emoji: '👍' });
  assert.equal(unreacted.body.message.reactions.length, 0);

  // Search within conversation
  const search = await request(app).get(`/api/messages/search?q=Bulk&conversationId=${state.dmId}`).set(auth(state.alice.token));
  assert.equal(search.status, 200);
  assert.equal(search.body.messages.length, 5);
  assert.equal(search.body.messages[0].content, 'Bulk message 5');

  // Regex characters in search must not break anything
  const regexSearch = await request(app).get('/api/messages/search?q=.*').set(auth(state.alice.token));
  assert.equal(regexSearch.status, 200);

  // Pagination (newest first in DB, returned oldest-first)
  const page1 = await request(app).get(`/api/conversations/${state.dmId}/messages?limit=3`).set(auth(state.bob.token));
  assert.equal(page1.status, 200);
  assert.equal(page1.body.messages.length, 3);
  assert.equal(page1.body.hasMore, true);
  assert.ok(page1.body.nextCursor);
  assert.ok(new Date(page1.body.messages[0].createdAt) < new Date(page1.body.messages[2].createdAt));
  const page2 = await request(app).get(`/api/conversations/${state.dmId}/messages?limit=3&before=${encodeURIComponent(page1.body.nextCursor)}`).set(auth(state.bob.token));
  assert.equal(page2.body.messages.length, 3);
  const ids1 = new Set(page1.body.messages.map((m) => m._id));
  assert.ok(page2.body.messages.every((m) => !ids1.has(m._id)));

  // Unread count for Bob should be > 0 before he reads
  const bobConvs = await request(app).get('/api/conversations').set(auth(state.bob.token));
  const bobDm = bobConvs.body.conversations.find((c) => c._id === state.dmId);
  assert.ok(bobDm.unreadCount >= 8, `expected unread, got ${bobDm.unreadCount}`);
  assert.ok(bobDm.lastMessage);
  assert.equal(bobDm.lastMessage.messageType, 'text');

  // Forward Alice's message to Dave
  const dmDave = await request(app).post('/api/conversations').set(auth(state.alice.token)).send({ isGroup: false, userId: state.dave.user._id });
  assert.equal(dmDave.status, 201);
  state.dmDaveId = dmDave.body.conversation._id;
  const forward = await request(app).post(`/api/messages/${state.msg1._id}/forward`).set(auth(state.alice.token)).send({ conversationIds: [state.dmDaveId] });
  assert.equal(forward.status, 201);
  assert.equal(forward.body.messages.length, 1);
  assert.equal(forward.body.messages[0].content, 'Hello Bob (edited)');

  // Delete a message (soft delete)
  const toDelete = await send('Delete me');
  const del = await request(app).delete(`/api/messages/${toDelete.body.message._id}`).set(auth(state.alice.token));
  assert.equal(del.status, 200);
  assert.ok(del.body.message.deletedAt);
  assert.equal(del.body.message.content, '');
  const forbiddenDel = await request(app).delete(`/api/messages/${state.replyMsg._id}`).set(auth(state.bob.token));
  assert.equal(forbiddenDel.status, 403);

  // DM conversations list for dave should include the forwarded message
  const daveConvs = await request(app).get('/api/conversations').set(auth(state.dave.token));
  assert.ok(daveConvs.body.conversations.some((c) => c._id === state.dmDaveId));
});

/* ───────────────────────────── File uploads & attachments ───────────────────────────── */

test('file uploads: valid image accepted, spoofed file rejected, attachments on messages', async () => {
  const noAuth = await request(app).post('/api/uploads').attach('file', PNG_BUFFER, { filename: 'pic.png', contentType: 'image/png' });
  assert.equal(noAuth.status, 401);

  const upload = await request(app).post('/api/uploads').set(auth(state.alice.token)).attach('file', PNG_BUFFER, { filename: 'pic.png', contentType: 'image/png' });
  assert.equal(upload.status, 201, JSON.stringify(upload.body));
  assert.equal(upload.body.file.kind, 'image');
  assert.equal(upload.body.file.messageType, 'image');
  assert.equal(upload.body.file.size, PNG_BUFFER.length);
  state.uploadedImage = upload.body.file;

  // The uploaded file is served statically with nosniff
  const fetched = await request(baseUrl).get(upload.body.file.url);
  assert.equal(fetched.status, 200);
  assert.equal(fetched.headers['x-content-type-options'], 'nosniff');

  // Executable disguised as PNG is rejected
  const spoofed = await request(app)
    .post('/api/uploads')
    .set(auth(state.alice.token))
    .attach('file', Buffer.from('MZ\x90\x00this is not a png'), { filename: 'virus.png', contentType: 'image/png' });
  assert.equal(spoofed.status, 400);

  // Disallowed extension is rejected
  const exe = await request(app).post('/api/uploads').set(auth(state.alice.token)).attach('file', Buffer.from('MZ'), { filename: 'bad.exe', contentType: 'application/octet-stream' });
  assert.equal(exe.status, 400);

  // Plain-text document accepted
  const txt = await request(app)
    .post('/api/uploads')
    .set(auth(state.alice.token))
    .attach('file', Buffer.from('Meeting notes\n- item one'), { filename: 'notes.txt', contentType: 'text/plain' });
  assert.equal(txt.status, 201, JSON.stringify(txt.body));
  assert.equal(txt.body.file.messageType, 'file');

  // Attachment message with caption
  const msg = await request(app)
    .post(`/api/conversations/${state.dmId}/messages`)
    .set(auth(state.alice.token))
    .send({ messageType: 'image', content: 'Look at this!', attachment: upload.body.file, clientId: 'img-1' });
  assert.equal(msg.status, 201, JSON.stringify(msg.body));
  assert.equal(msg.body.message.attachment.url, upload.body.file.url);
  assert.equal(msg.body.message.attachmentUrl, upload.body.file.url);
  state.imageMsg = msg.body.message;

  // Non-text message without attachment is rejected
  const noAttachment = await request(app).post(`/api/conversations/${state.dmId}/messages`).set(auth(state.alice.token)).send({ messageType: 'image', content: 'missing attachment' });
  assert.equal(noAttachment.status, 400);
});

/* ───────────────────────────── Socket.IO realtime ───────────────────────────── */

test('realtime: presence, typing, send, duplicate prevention, delivered and read receipts', async () => {
  const aliceSocket = await connectSocket(state.alice.token);
  state.aliceSocket = aliceSocket;

  // Alice sees the delivered event when Bob (offline until now) connects
  const deliveredEvent = waitFor(aliceSocket, 'messages:delivered', (p) => p.conversationId === state.dmId && p.userId === state.bob.user._id);
  const bobSocket = await connectSocket(state.bob.token);
  state.bobSocket = bobSocket;
  await deliveredEvent;

  const presenceEvent = await waitFor(aliceSocket, 'presence:update', (p) => p.userId === state.bob.user._id && p.online === true).catch(() => null);
  // Presence is broadcast on connect; if we missed the initial event, verify via API instead.
  const bobProfile = await request(app).get(`/api/users/${state.bob.user._id}`).set(auth(state.alice.token));
  assert.equal(bobProfile.body.user.status, 'online', `presence event: ${JSON.stringify(presenceEvent)}`);

  // Typing indicator
  const typingPromise = waitFor(bobSocket, 'typing:update', (p) => p.conversationId === state.dmId && p.isTyping === true);
  aliceSocket.emit('typing', { conversationId: state.dmId, isTyping: true });
  const typing = await typingPromise;
  assert.equal(typing.userId, state.alice.user._id);

  // Real-time message via socket with ack
  const receivePromise = waitFor(bobSocket, 'message:new', (p) => p.clientId === 'socket-msg-1');
  const ack = await emitAck(aliceSocket, 'message:send', { conversationId: state.dmId, content: 'Realtime hello!', clientId: 'socket-msg-1' });
  assert.equal(ack.ok, true, JSON.stringify(ack));
  const received = await receivePromise;
  assert.equal(received.content, 'Realtime hello!');
  assert.ok(received.deliveredTo.includes(state.bob.user._id), 'online recipient should be marked delivered');
  state.socketMsg = ack.message;

  // Retrying the same clientId returns the same message and does not duplicate
  let duplicateEvents = 0;
  const counter = (p) => {
    if (p.clientId === 'socket-msg-1') duplicateEvents += 1;
  };
  bobSocket.on('message:new', counter);
  const retry = await emitAck(aliceSocket, 'message:send', { conversationId: state.dmId, content: 'Realtime hello!', clientId: 'socket-msg-1' });
  assert.equal(retry.ok, true);
  assert.equal(retry.message._id, ack.message._id);
  await new Promise((r) => setTimeout(r, 250));
  bobSocket.off('message:new', counter);
  assert.equal(duplicateEvents, 0, 'duplicate message:new must not be emitted');

  // Empty send is rejected via ack without crashing the socket
  const bad = await emitAck(aliceSocket, 'message:send', { conversationId: state.dmId, content: '' });
  assert.equal(bad.ok, false);

  // Non-member cannot send into a conversation via socket
  const carolSocket = await connectSocket(state.carol.token);
  state.carolSocket = carolSocket;
  const outsider = await emitAck(carolSocket, 'message:send', { conversationId: state.dmId, content: 'intruder' });
  assert.equal(outsider.ok, false);

  // Read receipts
  const readPromise = waitFor(aliceSocket, 'message:read', (p) => p.conversationId === state.dmId && p.userId === state.bob.user._id);
  const readAck = await emitAck(bobSocket, 'message:read', { conversationId: state.dmId });
  assert.equal(readAck.ok, true);
  await readPromise;

  const history = await request(app).get(`/api/conversations/${state.dmId}/messages?limit=50`).set(auth(state.alice.token));
  const stored = history.body.messages.find((m) => m._id === state.socketMsg._id);
  assert.ok(stored.readBy.includes(state.bob.user._id), 'message should be marked read');
  const bobConvs = await request(app).get('/api/conversations').set(auth(state.bob.token));
  assert.equal(bobConvs.body.conversations.find((c) => c._id === state.dmId).unreadCount, 0);

  // Live edit + reaction are pushed to the other participant
  const updatedPromise = waitFor(bobSocket, 'message:updated', (p) => p._id === state.msg1._id && p.content === 'Edited live');
  const liveEdit = await request(app).patch(`/api/messages/${state.msg1._id}`).set(auth(state.alice.token)).send({ content: 'Edited live' });
  assert.equal(liveEdit.status, 200);
  await updatedPromise;

  // Delete push
  const deletedPromise = waitFor(bobSocket, 'message:deleted', (p) => p._id === state.replyMsg._id);
  const del = await request(app).delete(`/api/messages/${state.replyMsg._id}`).set(auth(state.alice.token));
  assert.equal(del.status, 200);
  await deletedPromise;
});

test('offline notifications for new messages and notification endpoints', async () => {
  // Clear notifications created by earlier tests (e.g. the forwarded message) for a clean slate.
  const existing = await request(app).get('/api/notifications?limit=50').set(auth(state.dave.token));
  for (const n of existing.body.notifications) {
    await request(app).delete(`/api/notifications/${n._id}`).set(auth(state.dave.token));
  }

  // Dave has never connected and is offline; send him a message
  const send = await request(app).post(`/api/conversations/${state.dmDaveId}/messages`).set(auth(state.alice.token)).send({ content: 'Ping Dave while offline' });
  assert.equal(send.status, 201);

  const list = await request(app).get('/api/notifications').set(auth(state.dave.token));
  assert.equal(list.status, 200);
  assert.equal(list.body.notifications.length, 1, 'offline recipient should get a notification');
  assert.equal(list.body.unreadCount, list.body.notifications.length);
  const first = list.body.notifications[0];
  assert.equal(first.type, 'message');
  assert.equal(first.isRead, false);
  state.notificationId = first._id;

  const read = await request(app).patch(`/api/notifications/${first._id}/read`).set(auth(state.dave.token));
  assert.equal(read.status, 200);
  assert.equal(read.body.notification.isRead, true);

  // Another user cannot mark Dave's notification
  const forbidden = await request(app).patch(`/api/notifications/${first._id}/read`).set(auth(state.bob.token));
  assert.equal(forbidden.status, 404);

  // Dave connecting now should NOT create new DB notifications for messages received online
  const daveSocket = await connectSocket(state.dave.token);
  state.daveSocket = daveSocket;
  await request(app).post(`/api/conversations/${state.dmDaveId}/messages`).set(auth(state.alice.token)).send({ content: 'Second ping while online' });
  await new Promise((r) => setTimeout(r, 250));
  daveSocket.disconnect();
  state.daveSocket = null;

  const whileOnline = await request(app).get('/api/notifications').set(auth(state.dave.token));
  assert.equal(whileOnline.body.unreadCount, 0, 'online users get realtime events instead of DB notifications');

  // Third message (Dave offline again) should notify and be persisted
  await request(app).post(`/api/conversations/${state.dmDaveId}/messages`).set(auth(state.alice.token)).send({ content: 'Third ping' });
  const afterOffline = await request(app).get('/api/notifications').set(auth(state.dave.token));
  assert.equal(afterOffline.body.unreadCount, 1);
  assert.equal(afterOffline.body.notifications.length, 2);

  const readAll = await request(app).post('/api/notifications/read-all').set(auth(state.dave.token));
  assert.equal(readAll.status, 200);
  const finalList = await request(app).get('/api/notifications').set(auth(state.dave.token));
  assert.equal(finalList.body.unreadCount, 0);
});

/* ───────────────────────────── Group chats ───────────────────────────── */

test('group chat: create, admin permissions, add/remove members, leave', async () => {
  const created = await request(app)
    .post('/api/conversations')
    .set(auth(state.alice.token))
    .send({ isGroup: true, groupName: 'Project Team', groupDescription: 'Planning', memberIds: [state.bob.user._id, state.carol.user._id] });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const group = created.body.conversation;
  assert.equal(group.isGroup, true);
  assert.equal(group.groupName, 'Project Team');
  assert.equal(group.participants.length, 3);
  assert.equal(group.mySettings.role, 'admin');
  state.groupId = group._id;

  const groupMembership = group.participants.find((p) => p.username === 'alice');
  assert.equal(groupMembership.memberRole, 'admin');

  // System message exists in history
  const history = await request(app).get(`/api/conversations/${state.groupId}/messages`).set(auth(state.bob.token));
  assert.equal(history.status, 200);
  assert.equal(history.body.messages[0].messageType, 'system');

  // Non-admin cannot rename
  const renameForbidden = await request(app).patch(`/api/conversations/${state.groupId}`).set(auth(state.bob.token)).send({ groupName: 'Hacked' });
  assert.equal(renameForbidden.status, 403);

  // Admin renames
  const renamed = await request(app).patch(`/api/conversations/${state.groupId}`).set(auth(state.alice.token)).send({ groupName: 'Project Team Alpha' });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.body.conversation.groupName, 'Project Team Alpha');

  // Everyone's got the conversation:new event (checked indirectly through the API)
  const bobConvs = await request(app).get('/api/conversations').set(auth(state.bob.token));
  assert.ok(bobConvs.body.conversations.some((c) => c._id === state.groupId && c.isGroup));

  // Group message
  const send = await request(app).post(`/api/conversations/${state.groupId}/messages`).set(auth(state.bob.token)).send({ content: 'Hello team!' });
  assert.equal(send.status, 201);

  // Members are synced to the room: Carol's open socket receives group messages
  const groupMsgPromise = waitFor(state.carolSocket, 'message:new', (p) => p.conversationId === state.groupId && p.content === 'Live group message');
  const live = await emitAck(state.bobSocket, 'message:send', { conversationId: state.groupId, content: 'Live group message', clientId: 'grp-1' });
  assert.equal(live.ok, true, JSON.stringify(live));
  await groupMsgPromise;

  // Admin adds Dave
  const addDave = await request(app).post(`/api/conversations/${state.groupId}/members`).set(auth(state.alice.token)).send({ userIds: [state.dave.user._id] });
  assert.equal(addDave.status, 200);
  assert.equal(addDave.body.conversation.participants.length, 4);

  // Non-admin cannot add/remove
  const addForbidden = await request(app).post(`/api/conversations/${state.groupId}/members`).set(auth(state.bob.token)).send({ userIds: [state.dave.user._id] });
  assert.equal(addForbidden.status, 403);

  // Promote Bob to admin
  const promote = await request(app).patch(`/api/conversations/${state.groupId}/members/${state.bob.user._id}`).set(auth(state.alice.token)).send({ role: 'admin' });
  assert.equal(promote.status, 200);
  assert.equal(promote.body.conversation.participants.find((p) => p.username === 'bob').memberRole, 'admin');

  // Bob (now admin) removes Dave
  const removeDave = await request(app).delete(`/api/conversations/${state.groupId}/members/${state.dave.user._id}`).set(auth(state.bob.token));
  assert.equal(removeDave.status, 200);
  assert.equal(removeDave.body.conversation.participants.some((p) => p.username === 'dave'), false);

  // Removed user lost access
  const daveAccess = await request(app).get(`/api/conversations/${state.groupId}`).set(auth(state.dave.token));
  assert.equal(daveAccess.status, 404);

  // Group settings for Bob (mute/archive/pin)
  const settings = await request(app).patch(`/api/conversations/${state.groupId}/settings`).set(auth(state.bob.token)).send({ muted: true, pinned: true });
  assert.equal(settings.status, 200);
  assert.equal(settings.body.conversation.mySettings.muted, true);
  assert.equal(settings.body.conversation.mySettings.pinned, true);
  await request(app).patch(`/api/conversations/${state.groupId}/settings`).set(auth(state.bob.token)).send({ muted: false });

  // Dave tries to leave a group he isn't in
  const leaveNotMember = await request(app).post(`/api/conversations/${state.groupId}/leave`).set(auth(state.dave.token));
  assert.equal(leaveNotMember.status, 404);

  // Bob leaves; Alice remains admin
  const leave = await request(app).post(`/api/conversations/${state.groupId}/leave`).set(auth(state.bob.token));
  assert.equal(leave.status, 200);
  const bobAfter = await request(app).get(`/api/conversations/${state.groupId}`).set(auth(state.bob.token));
  assert.equal(bobAfter.status, 404);
  const aliceView = await request(app).get(`/api/conversations/${state.groupId}`).set(auth(state.alice.token));
  assert.equal(aliceView.body.conversation.participants.length, 2);
});

/* ───────────────────────────── Admin ───────────────────────────── */

test('admin: access control, stats, user management, suspension and reports', async () => {
  const forbidden = await request(app).get('/api/admin/stats').set(auth(state.alice.token));
  assert.equal(forbidden.status, 403);

  // Promote Alice to admin directly in the DB (bootstrap path is env driven)
  await User.updateOne({ _id: state.alice.user._id }, { $set: { role: 'admin' } });

  const stats = await request(app).get('/api/admin/stats').set(auth(state.alice.token));
  assert.equal(stats.status, 200);
  assert.ok(stats.body.totals.totalUsers >= 4);
  assert.ok(stats.body.totals.totalMessages > 0);
  assert.ok(stats.body.totals.totalConversations >= 3);
  assert.equal(stats.body.daily.length, 7);
  assert.ok(stats.body.totals.onlineUsers >= 1);

  const users = await request(app).get('/api/admin/users?q=bob').set(auth(state.alice.token));
  assert.equal(users.status, 200);
  assert.equal(users.body.users.length, 1);
  assert.equal(users.body.users[0].email, 'bob@example.com');

  // Suspend Dave
  const suspend = await request(app).patch(`/api/admin/users/${state.dave.user._id}`).set(auth(state.alice.token)).send({ accountStatus: 'suspended' });
  assert.equal(suspend.status, 200);
  assert.equal(suspend.body.user.accountStatus, 'suspended');

  // Suspended user cannot log in, and existing tokens stop working
  const login = await request(app).post('/api/auth/login').send({ email: 'dave@example.com', password: 'Password123' });
  assert.equal(login.status, 403);
  const me = await request(app).get('/api/auth/me').set(auth(state.dave.token));
  assert.equal(me.status, 403);

  // Admin cannot suspend themselves
  const selfSuspend = await request(app).patch(`/api/admin/users/${state.alice.user._id}`).set(auth(state.alice.token)).send({ accountStatus: 'suspended' });
  assert.equal(selfSuspend.status, 400);

  // Report management
  const reports = await request(app).get('/api/admin/reports?status=open').set(auth(state.alice.token));
  assert.equal(reports.status, 200);
  assert.ok(reports.body.reports.length >= 1);
  const reportId = reports.body.reports[0]._id;
  const resolve = await request(app).patch(`/api/admin/reports/${reportId}`).set(auth(state.alice.token)).send({ status: 'resolved' });
  assert.equal(resolve.status, 200);
  assert.equal(resolve.body.report.status, 'resolved');

  // Unsuspend Dave and restore user role for Alice not needed afterwards
  const unsuspend = await request(app).patch(`/api/admin/users/${state.dave.user._id}`).set(auth(state.alice.token)).send({ accountStatus: 'active' });
  assert.equal(unsuspend.status, 200);
  const relogin = await request(app).post('/api/auth/login').send({ email: 'dave@example.com', password: 'Password123' });
  assert.equal(relogin.status, 200);
  state.dave = { token: relogin.body.token, user: relogin.body.user };
});

/* ───────────────────────────── Security & account lifecycle ───────────────────────────── */

test('blocked users cannot message each other and injection payloads are handled', async () => {
  // Bob blocks Alice -> existing DM refuses new messages from Alice
  const block = await request(app).post(`/api/users/${state.alice.user._id}/block`).set(auth(state.bob.token));
  assert.equal(block.status, 200);
  const send = await request(app).post(`/api/conversations/${state.dmId}/messages`).set(auth(state.alice.token)).send({ content: 'Can you see this?' });
  assert.equal(send.status, 403);
  const bobSend = await request(app).post(`/api/conversations/${state.dmId}/messages`).set(auth(state.bob.token)).send({ content: 'hi' });
  assert.equal(bobSend.status, 403);
  const conv = await request(app).get(`/api/conversations/${state.dmId}`).set(auth(state.alice.token));
  assert.equal(conv.body.conversation.blockedByOther, true);

  await request(app).delete(`/api/users/${state.alice.user._id}/block`).set(auth(state.bob.token));

  // NoSQL operator injection attempt is rejected by validation and stripped
  const injection = await request(app).post('/api/auth/login').send({ email: { $ne: null }, password: { $ne: null } });
  assert.equal(injection.status, 400);

  // Stored XSS payloads are returned as plain text (client renders them escaped)
  const xss = await request(app).post(`/api/conversations/${state.dmId}/messages`).set(auth(state.alice.token)).send({ content: '<script>alert("xss")</script>' });
  assert.equal(xss.status, 201);
  assert.equal(xss.body.message.content, '<script>alert("xss")</script>');
});

test('account deletion anonymizes the account and blocks login', async () => {
  const wrong = await request(app).delete('/api/users/me').set(auth(state.carol.token)).send({ password: 'WrongPass123' });
  assert.equal(wrong.status, 400);

  const deleted = await request(app).delete('/api/users/me').set(auth(state.carol.token)).send({ password: 'Password123' });
  assert.equal(deleted.status, 200);

  const login = await request(app).post('/api/auth/login').send({ email: 'carol@example.com', password: 'Password123' });
  assert.equal(login.status, 401);

  const oldToken = await request(app).get('/api/auth/me').set(auth(state.carol.token));
  assert.equal(oldToken.status, 401);

  // Carol's messages in the group remain, authored by "Deleted user"
  const convs = await request(app).get('/api/conversations').set(auth(state.alice.token));
  const group = convs.body.conversations.find((c) => c._id === state.groupId);
  const carolEntry = group.participants.find((p) => p.fullName === 'Deleted user');
  assert.ok(carolEntry, 'deleted participant should be anonymized');
});

test('change password invalidates other sessions', async () => {
  const login2 = await request(app).post('/api/auth/login').send({ email: 'bob@example.com', password: 'Password123' });
  assert.equal(login2.status, 200);
  const secondToken = login2.body.token;

  const change = await request(app)
    .patch('/api/users/me/password')
    .set(auth(state.bob.token))
    .send({ currentPassword: 'Password123', newPassword: 'NewBobPass456', confirmPassword: 'NewBobPass456' });
  assert.equal(change.status, 200);

  // Current session still works, the other one is signed out
  const current = await request(app).get('/api/auth/me').set(auth(state.bob.token));
  assert.equal(current.status, 200);
  const other = await request(app).get('/api/auth/me').set(auth(secondToken));
  assert.equal(other.status, 401);

  const oldPass = await request(app).post('/api/auth/login').send({ email: 'bob@example.com', password: 'Password123' });
  assert.equal(oldPass.status, 401);
  const newPass = await request(app).post('/api/auth/login').send({ email: 'bob@example.com', password: 'NewBobPass456' });
  assert.equal(newPass.status, 200);
});
