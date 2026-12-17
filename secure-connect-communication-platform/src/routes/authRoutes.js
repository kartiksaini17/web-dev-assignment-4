const crypto = require('crypto');
const bcrypt = require('bcrypt');
const express = require('express');
const jwt = require('jsonwebtoken');
const { asyncHandler, cleanString, publicUser } = require('../utils');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function createAuthRoutes({ database, config, activityBus, authenticate, authLimiter }) {
  const router = express.Router();

  router.post(
    '/signup',
    authLimiter,
    asyncHandler(async (request, response) => {
      const username = cleanString(request.body.username);
      const email = cleanString(request.body.email).toLowerCase();
      const password = typeof request.body.password === 'string' ? request.body.password : '';

      if (username.length < 3 || username.length > 30) {
        return response.status(400).json({ message: 'Username must contain 3 to 30 characters.' });
      }
      if (!EMAIL_PATTERN.test(email) || email.length > 254) {
        return response.status(400).json({ message: 'Enter a valid email address.' });
      }
      if (password.length < 8 || password.length > 128) {
        return response.status(400).json({ message: 'Password must contain 8 to 128 characters.' });
      }

      const passwordHash = await bcrypt.hash(password, 12);
      const now = new Date().toISOString();

      const result = await database.mutate((data) => {
        const duplicate = data.users.some(
          (user) =>
            user.email.toLowerCase() === email ||
            user.username.toLowerCase() === username.toLowerCase(),
        );

        if (duplicate) return null;

        const user = {
          id: crypto.randomUUID(),
          username,
          email,
          passwordHash,
          role: 'user',
          createdAt: now,
        };
        data.users.push(user);
        return user;
      });

      if (!result) {
        return response.status(409).json({ message: 'That username or email is already registered.' });
      }

      activityBus.emit('user:registered', result);
      return response.status(201).json({
        message: 'User registered successfully.',
        user: publicUser(result),
      });
    }),
  );

  router.post(
    '/login',
    authLimiter,
    asyncHandler(async (request, response) => {
      const email = cleanString(request.body.email).toLowerCase();
      const password = typeof request.body.password === 'string' ? request.body.password : '';
      const data = await database.read();
      const user = data.users.find((candidate) => candidate.email.toLowerCase() === email);

      if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
        return response.status(401).json({ message: 'Invalid email or password.' });
      }

      const token = jwt.sign(
        { username: user.username },
        config.jwtSecret,
        {
          algorithm: 'HS256',
          subject: user.id,
          issuer: config.jwtIssuer,
          audience: config.jwtAudience,
          expiresIn: config.jwtExpiresIn,
        },
      );

      activityBus.emit('user:login', user);
      return response.json({
        message: 'Login successful.',
        token,
        user: publicUser(user),
      });
    }),
  );

  router.get('/me', authenticate, (request, response) => {
    response.json({ user: request.user });
  });

  return router;
}

module.exports = { createAuthRoutes };
