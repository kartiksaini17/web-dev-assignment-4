const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const ROOM_PATTERN = /^[a-zA-Z0-9_-]{1,40}$/;

function createChat({ io, database, config, activityBus }) {
  io.use(async (socket, next) => {
    try {
      const header = socket.handshake.headers.authorization || '';
      const headerToken = header.toLowerCase().startsWith('bearer ') ? header.slice(7) : null;
      const token = socket.handshake.auth?.token || headerToken;
      const payload = jwt.verify(token, config.jwtSecret, {
        algorithms: ['HS256'],
        issuer: config.jwtIssuer,
        audience: config.jwtAudience,
      });
      const data = await database.read();
      const user = data.users.find((candidate) => candidate.id === payload.sub);

      if (!user) return next(new Error('Authentication failed.'));
      socket.user = { id: user.id, username: user.username, role: user.role };
      return next();
    } catch {
      return next(new Error('Authentication failed.'));
    }
  });

  io.on('connection', (socket) => {
    const joinedRooms = new Set();
    const messageTimes = [];

    socket.emit('chat-ready', { user: socket.user });

    socket.on('join-room', async (payload = {}, callback) => {
      const reply = typeof callback === 'function' ? callback : () => undefined;
      const room = typeof payload.room === 'string' ? payload.room.trim() : '';
      if (!ROOM_PATTERN.test(room)) {
        return reply({ ok: false, message: 'Room names may use letters, numbers, - and _.' });
      }

      await socket.join(room);
      joinedRooms.add(room);
      const data = await database.read();
      const history = data.messages.filter((message) => message.room === room).slice(-50);
      activityBus.emit('chat:joined', { username: socket.user.username, room });
      socket.to(room).emit('system-message', {
        room,
        content: `${socket.user.username} joined the room.`,
        createdAt: new Date().toISOString(),
      });
      return reply({ ok: true, room, history });
    });

    socket.on('chat-message', async (payload = {}, callback) => {
      const reply = typeof callback === 'function' ? callback : () => undefined;
      const room = typeof payload.room === 'string' ? payload.room.trim() : '';
      const content = typeof payload.content === 'string' ? payload.content.trim() : '';

      if (!joinedRooms.has(room)) {
        return reply({ ok: false, message: 'Join the room before sending messages.' });
      }
      if (!content || content.length > 500) {
        return reply({ ok: false, message: 'Messages must contain 1 to 500 characters.' });
      }

      const now = Date.now();
      while (messageTimes.length && messageTimes[0] < now - 5000) messageTimes.shift();
      if (messageTimes.length >= 8) {
        return reply({ ok: false, message: 'Please slow down before sending another message.' });
      }
      messageTimes.push(now);

      const message = {
        id: crypto.randomUUID(),
        room,
        userId: socket.user.id,
        username: socket.user.username,
        content,
        createdAt: new Date().toISOString(),
      };

      await database.mutate((data) => {
        data.messages.push(message);
        if (data.messages.length > 500) data.messages.splice(0, data.messages.length - 500);
      });
      activityBus.emit('chat:message', message);
      io.to(room).emit('chat-message', message);
      return reply({ ok: true, message });
    });

    socket.on('typing', (payload = {}) => {
      const room = typeof payload.room === 'string' ? payload.room.trim() : '';
      if (joinedRooms.has(room)) {
        socket.to(room).emit('typing', { room, username: socket.user.username });
      }
    });
  });
}

module.exports = { createChat };
