const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { io: connectSocket } = require('socket.io-client');
const { createApplication } = require('../src/app');

test('authentication, RBAC, notes CRUD, and real-time chat work together', async (context) => {
  const temporaryDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'secure-connect-'));
  const logs = [];
  const logger = { info: (message) => logs.push(message) };
  const application = await createApplication({
    databasePath: path.join(temporaryDirectory, 'database.json'),
    jwtSecret: 'test-secret-that-is-longer-than-thirty-two-characters',
    logger,
  });

  await new Promise((resolve) => application.httpServer.listen(0, '127.0.0.1', resolve));
  const address = application.httpServer.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  context.after(async () => {
    await new Promise((resolve) => application.io.close(resolve));
    await fs.rm(temporaryDirectory, { recursive: true, force: true });
  });

  async function request(route, { token, ...options } = {}) {
    const response = await fetch(`${baseUrl}${route}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
    return { status: response.status, body: await response.json() };
  }

  const health = await request('/api/health');
  assert.equal(health.status, 200);

  const signup = await request('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ username: 'Victor', email: 'victor@example.com', password: 'strong-pass-123' }),
  });
  assert.equal(signup.status, 201);
  assert.equal(signup.body.user.role, 'user');
  assert.equal(signup.body.user.passwordHash, undefined);

  const duplicate = await request('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ username: 'Victor', email: 'victor@example.com', password: 'strong-pass-123' }),
  });
  assert.equal(duplicate.status, 409);

  const badLogin = await request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'victor@example.com', password: 'wrong-password' }),
  });
  assert.equal(badLogin.status, 401);

  const login = await request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'victor@example.com', password: 'strong-pass-123' }),
  });
  assert.equal(login.status, 200);
  const token = login.body.token;
  assert.ok(token);

  const blocked = await request('/api/notes');
  assert.equal(blocked.status, 401);

  const protectedResource = await request('/api/protected', { token });
  assert.equal(protectedResource.status, 200);

  const created = await request('/api/notes', {
    token,
    method: 'POST',
    body: JSON.stringify({ title: 'My First Note', content: 'A private lab note.' }),
  });
  assert.equal(created.status, 201);
  const noteId = created.body.note.id;

  const notes = await request('/api/notes', { token });
  assert.equal(notes.status, 200);
  assert.equal(notes.body.notes.length, 1);

  const updated = await request(`/api/notes/${noteId}`, {
    token,
    method: 'PUT',
    body: JSON.stringify({ title: 'Updated Note', content: 'Updated content.' }),
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.note.title, 'Updated Note');

  const deniedAdmin = await request('/api/admin/users', { token });
  assert.equal(deniedAdmin.status, 403);

  await application.database.mutate((data) => {
    data.users[0].role = 'admin';
  });
  const adminUsers = await request('/api/admin/users', { token });
  assert.equal(adminUsers.status, 200);
  assert.equal(adminUsers.body.users.length, 1);

  const socket = connectSocket(baseUrl, {
    auth: { token },
    transports: ['websocket'],
    forceNew: true,
  });
  context.after(() => socket.close());
  await new Promise((resolve, reject) => {
    socket.once('connect', resolve);
    socket.once('connect_error', reject);
  });

  const joined = await new Promise((resolve) => {
    socket.emit('join-room', { room: 'general' }, resolve);
  });
  assert.equal(joined.ok, true);

  const receivedMessage = new Promise((resolve) => socket.once('chat-message', resolve));
  const sent = await new Promise((resolve) => {
    socket.emit('chat-message', { room: 'general', content: 'Backend is ready.' }, resolve);
  });
  assert.equal(sent.ok, true);
  assert.equal((await receivedMessage).content, 'Backend is ready.');

  const deleted = await request(`/api/notes/${noteId}`, { token, method: 'DELETE' });
  assert.equal(deleted.status, 200);
  assert.ok(logs.some((entry) => entry.includes('User registered')));
  assert.ok(logs.some((entry) => entry.includes('[general] Victor: Backend is ready.')));
});
