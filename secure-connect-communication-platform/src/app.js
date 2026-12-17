const path = require('path');
const express = require('express');
const { createServer } = require('http');
const { Server } = require('socket.io');
const { createActivityBus } = require('./activity');
const { createChat } = require('./chat');
const { buildConfig } = require('./config');
const { JsonDatabase } = require('./database');
const { createAuthMiddleware } = require('./middleware/auth');
const { createRateLimiter } = require('./middleware/rateLimit');
const { createAuthRoutes } = require('./routes/authRoutes');
const { createNoteRoutes } = require('./routes/noteRoutes');
const { createProtectedRoutes } = require('./routes/protectedRoutes');

async function createApplication(options = {}) {
  const config = buildConfig(options);
  const database = new JsonDatabase(config.databasePath);
  await database.init();

  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    maxHttpBufferSize: 100_000,
    cors: { origin: false },
  });
  const activityBus = createActivityBus(options.logger || console);
  const { authenticate, authorize } = createAuthMiddleware({ database, config });
  const authLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, limit: 30 });

  app.disable('x-powered-by');
  app.use((_request, response, next) => {
    response.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    });
    next();
  });
  app.use(express.json({ limit: '20kb' }));
  app.use(express.static(path.resolve(__dirname, '..', 'public')));

  app.get('/api/health', (_request, response) => {
    response.json({ status: 'ok', service: 'secure-connect-platform' });
  });
  app.use(
    '/api/auth',
    createAuthRoutes({ database, config, activityBus, authenticate, authLimiter }),
  );
  app.use('/api/notes', createNoteRoutes({ database, activityBus, authenticate }));
  app.use('/api', createProtectedRoutes({ database, authenticate, authorize }));

  app.use('/api', (_request, response) => {
    response.status(404).json({ message: 'API route not found.' });
  });
  app.use((error, _request, response, _next) => {
    console.error(error);
    response.status(500).json({ message: 'An unexpected server error occurred.' });
  });

  createChat({ io, database, config, activityBus });
  return { app, httpServer, io, database, config, activityBus };
}

module.exports = { createApplication };
