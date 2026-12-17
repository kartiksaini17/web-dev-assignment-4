const express = require('express');
const { asyncHandler, publicUser } = require('../utils');

function createProtectedRoutes({ database, authenticate, authorize }) {
  const router = express.Router();

  router.get('/protected', authenticate, (request, response) => {
    response.json({
      message: `Welcome ${request.user.username}. This is a protected resource.`,
      user: request.user,
    });
  });

  router.get(
    '/admin/users',
    authenticate,
    authorize('admin'),
    asyncHandler(async (_request, response) => {
      const data = await database.read();
      response.json({ users: data.users.map(publicUser) });
    }),
  );

  return router;
}

module.exports = { createProtectedRoutes };
