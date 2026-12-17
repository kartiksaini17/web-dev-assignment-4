const { EventEmitter } = require('events');

function createActivityBus(logger = console) {
  const bus = new EventEmitter();

  bus.on('user:registered', ({ username, email }) => {
    logger.info(`[event] User registered: ${username} <${email}>`);
  });

  bus.on('user:login', ({ username }) => {
    logger.info(`[event] User logged in: ${username}`);
  });

  bus.on('note:created', ({ username, noteId }) => {
    logger.info(`[event] ${username} created note ${noteId}`);
  });

  bus.on('chat:joined', ({ username, room }) => {
    logger.info(`[${room}] ${username} joined the room`);
  });

  bus.on('chat:message', ({ username, room, content }) => {
    logger.info(`[${room}] ${username}: ${content}`);
  });

  return bus;
}

module.exports = { createActivityBus };
