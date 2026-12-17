const state = {
  token: sessionStorage.getItem('secureConnectToken'),
  user: null,
  notes: [],
  socket: null,
  room: 'general',
  typingTimer: null,
};

const elements = {
  authView: document.querySelector('#authView'),
  dashboardView: document.querySelector('#dashboardView'),
  loginForm: document.querySelector('#loginForm'),
  signupForm: document.querySelector('#signupForm'),
  logoutButton: document.querySelector('#logoutButton'),
  connectionStatus: document.querySelector('#connectionStatus'),
  welcomeTitle: document.querySelector('#welcomeTitle'),
  roleBadge: document.querySelector('#roleBadge'),
  noteForm: document.querySelector('#noteForm'),
  notesList: document.querySelector('#notesList'),
  newNoteButton: document.querySelector('#newNoteButton'),
  cancelNoteButton: document.querySelector('#cancelNoteButton'),
  roomForm: document.querySelector('#roomForm'),
  roomLabel: document.querySelector('#roomLabel'),
  messagesList: document.querySelector('#messagesList'),
  messageForm: document.querySelector('#messageForm'),
  typingIndicator: document.querySelector('#typingIndicator'),
  adminPanel: document.querySelector('#adminPanel'),
  usersList: document.querySelector('#usersList'),
  toast: document.querySelector('#toast'),
};

function notify(message, isError = false) {
  elements.toast.textContent = message;
  elements.toast.classList.toggle('error', isError);
  elements.toast.classList.add('visible');
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => elements.toast.classList.remove('visible'), 2800);
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
      ...options.headers,
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.message || 'Request failed.');
  return body;
}

function showAuthenticated(user) {
  state.user = user;
  elements.authView.classList.add('hidden');
  elements.dashboardView.classList.remove('hidden');
  elements.logoutButton.classList.remove('hidden');
  elements.welcomeTitle.textContent = `Welcome, ${user.username}`;
  elements.roleBadge.textContent = user.role.toUpperCase();
  elements.adminPanel.classList.toggle('hidden', user.role !== 'admin');
  loadNotes();
  if (user.role === 'admin') loadUsers();
  connectChat();
}

function logout(message) {
  state.socket?.disconnect();
  state.socket = null;
  state.token = null;
  state.user = null;
  sessionStorage.removeItem('secureConnectToken');
  elements.authView.classList.remove('hidden');
  elements.dashboardView.classList.add('hidden');
  elements.logoutButton.classList.add('hidden');
  elements.connectionStatus.classList.remove('online');
  elements.connectionStatus.innerHTML = '<i></i> Offline';
  if (message) notify(message);
}

document.querySelectorAll('[data-auth-tab]').forEach((button) => {
  button.addEventListener('click', () => {
    document.querySelectorAll('[data-auth-tab]').forEach((tab) => tab.classList.remove('active'));
    button.classList.add('active');
    const login = button.dataset.authTab === 'login';
    elements.loginForm.classList.toggle('hidden', !login);
    elements.signupForm.classList.toggle('hidden', login);
  });
});

elements.signupForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const values = Object.fromEntries(new FormData(form));
  try {
    await api('/api/auth/signup', { method: 'POST', body: JSON.stringify(values) });
    notify('Account created. You can log in now.');
    form.reset();
    document.querySelector('[data-auth-tab="login"]').click();
    elements.loginForm.elements.email.value = values.email;
  } catch (error) {
    notify(error.message, true);
  }
});

elements.loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const values = Object.fromEntries(new FormData(form));
  try {
    const result = await api('/api/auth/login', { method: 'POST', body: JSON.stringify(values) });
    state.token = result.token;
    sessionStorage.setItem('secureConnectToken', result.token);
    showAuthenticated(result.user);
    form.reset();
  } catch (error) {
    notify(error.message, true);
  }
});

elements.logoutButton.addEventListener('click', () => logout('You have been logged out.'));

async function loadNotes() {
  try {
    const result = await api('/api/notes');
    state.notes = result.notes;
    renderNotes();
  } catch (error) {
    notify(error.message, true);
  }
}

function renderNotes() {
  elements.notesList.replaceChildren();
  if (!state.notes.length) {
    const empty = document.createElement('p');
    empty.className = 'empty-state';
    empty.textContent = 'No notes yet. Create your first private note.';
    elements.notesList.append(empty);
    return;
  }

  state.notes.forEach((note) => {
    const card = document.createElement('article');
    card.className = 'note-card';
    const heading = document.createElement('h3');
    const content = document.createElement('p');
    const meta = document.createElement('div');
    const date = document.createElement('span');
    const actions = document.createElement('div');
    const edit = document.createElement('button');
    const remove = document.createElement('button');

    heading.textContent = note.title;
    content.textContent = note.content;
    meta.className = 'note-meta';
    date.textContent = new Date(note.updatedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
    actions.className = 'note-actions';
    edit.className = 'text-button';
    edit.textContent = 'Edit';
    remove.className = 'text-button danger';
    remove.textContent = 'Delete';
    edit.addEventListener('click', () => editNote(note));
    remove.addEventListener('click', () => deleteNote(note));
    actions.append(edit, remove);
    meta.append(date, actions);
    card.append(heading, content, meta);
    elements.notesList.append(card);
  });
}

function openNoteForm() {
  elements.noteForm.classList.remove('hidden');
  elements.noteForm.elements.title.focus();
}

function closeNoteForm() {
  elements.noteForm.reset();
  elements.noteForm.elements.id.value = '';
  elements.noteForm.classList.add('hidden');
}

function editNote(note) {
  openNoteForm();
  elements.noteForm.elements.id.value = note.id;
  elements.noteForm.elements.title.value = note.title;
  elements.noteForm.elements.content.value = note.content;
}

async function deleteNote(note) {
  if (!window.confirm(`Delete “${note.title}”?`)) return;
  try {
    await api(`/api/notes/${note.id}`, { method: 'DELETE' });
    notify('Note deleted.');
    loadNotes();
  } catch (error) {
    notify(error.message, true);
  }
}

elements.newNoteButton.addEventListener('click', openNoteForm);
elements.cancelNoteButton.addEventListener('click', closeNoteForm);
elements.noteForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(event.currentTarget));
  const id = values.id;
  delete values.id;
  try {
    await api(id ? `/api/notes/${id}` : '/api/notes', {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(values),
    });
    notify(id ? 'Note updated.' : 'Note created.');
    closeNoteForm();
    loadNotes();
  } catch (error) {
    notify(error.message, true);
  }
});

function connectChat() {
  state.socket?.disconnect();
  state.socket = io({ auth: { token: state.token } });

  state.socket.on('connect', () => {
    elements.connectionStatus.classList.add('online');
    elements.connectionStatus.innerHTML = '<i></i> Live';
    joinRoom(state.room);
  });
  state.socket.on('disconnect', () => {
    elements.connectionStatus.classList.remove('online');
    elements.connectionStatus.innerHTML = '<i></i> Reconnecting';
  });
  state.socket.on('connect_error', (error) => {
    if (error.message === 'Authentication failed.') logout('Your session expired. Please log in again.');
  });
  state.socket.on('chat-message', appendMessage);
  state.socket.on('system-message', appendSystemMessage);
  state.socket.on('typing', ({ username, room }) => {
    if (room !== state.room) return;
    elements.typingIndicator.textContent = `${username} is typing...`;
    clearTimeout(state.typingTimer);
    state.typingTimer = setTimeout(() => (elements.typingIndicator.textContent = ''), 1200);
  });
}

function joinRoom(room) {
  state.socket.emit('join-room', { room }, (result) => {
    if (!result.ok) return notify(result.message, true);
    state.room = room;
    elements.roomLabel.textContent = room;
    elements.messageForm.elements.content.placeholder = `Message #${room}`;
    elements.messagesList.replaceChildren();
    result.history.forEach(appendMessage);
    appendSystemMessage({ content: `You joined #${room}.` });
  });
}

function appendMessage(message) {
  if (message.room !== state.room) return;
  const wrapper = document.createElement('article');
  const avatar = document.createElement('div');
  const body = document.createElement('div');
  const head = document.createElement('div');
  const username = document.createElement('strong');
  const time = document.createElement('time');
  const content = document.createElement('p');
  wrapper.className = 'message';
  avatar.className = 'avatar';
  avatar.textContent = message.username.slice(0, 2).toUpperCase();
  head.className = 'message-head';
  username.textContent = message.username;
  time.textContent = new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  content.textContent = message.content;
  head.append(username, time);
  body.append(head, content);
  wrapper.append(avatar, body);
  elements.messagesList.append(wrapper);
  elements.messagesList.scrollTop = elements.messagesList.scrollHeight;
}

function appendSystemMessage(message) {
  const item = document.createElement('p');
  item.className = 'system-message';
  item.textContent = message.content;
  elements.messagesList.append(item);
  elements.messagesList.scrollTop = elements.messagesList.scrollHeight;
}

elements.roomForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const room = event.currentTarget.elements.room.value.trim();
  if (room) joinRoom(room);
});

elements.messageForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const input = event.currentTarget.elements.content;
  const content = input.value.trim();
  if (!content) return;
  state.socket.emit('chat-message', { room: state.room, content }, (result) => {
    if (!result.ok) notify(result.message, true);
  });
  input.value = '';
});

elements.messageForm.elements.content.addEventListener('input', () => {
  state.socket?.emit('typing', { room: state.room });
});

async function loadUsers() {
  try {
    const result = await api('/api/admin/users');
    elements.usersList.replaceChildren();
    result.users.forEach((user) => {
      const row = document.createElement('div');
      const name = document.createElement('strong');
      const email = document.createElement('span');
      const role = document.createElement('span');
      row.className = 'user-row';
      name.textContent = user.username;
      email.textContent = user.email;
      role.textContent = `Role: ${user.role}`;
      row.append(name, email, role);
      elements.usersList.append(row);
    });
  } catch (error) {
    notify(error.message, true);
  }
}

async function restoreSession() {
  if (!state.token) return;
  try {
    const result = await api('/api/auth/me');
    showAuthenticated(result.user);
  } catch {
    logout();
  }
}

restoreSession();
