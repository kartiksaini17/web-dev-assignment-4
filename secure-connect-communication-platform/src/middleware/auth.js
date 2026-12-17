const jwt = require('jsonwebtoken');
const { asyncHandler } = require('../utils');

function readBearerToken(request) {
  const authorization = request.get('authorization') || '';
  const [scheme, token] = authorization.split(' ');
  return scheme?.toLowerCase() === 'bearer' && token ? token : null;
}

function createAuthMiddleware({ database, config }) {
  const authenticate = asyncHandler(async (request, response, next) => {
    const token = readBearerToken(request);

    if (!token) {
      return response.status(401).json({ message: 'Authentication token is required.' });
    }

    try {
      const payload = jwt.verify(token, config.jwtSecret, {
        algorithms: ['HS256'],
        issuer: config.jwtIssuer,
        audience: config.jwtAudience,
      });
      const data = await database.read();
      const user = data.users.find((candidate) => candidate.id === payload.sub);

      if (!user) {
        return response.status(401).json({ message: 'The account for this token no longer exists.' });
      }

      request.user = {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
      };
      return next();
    } catch {
      return response.status(401).json({ message: 'Authentication token is invalid or expired.' });
    }
  });

  const authorize = (...roles) => (request, response, next) => {
    if (!request.user || !roles.includes(request.user.role)) {
      return response.status(403).json({ message: 'You do not have permission to access this resource.' });
    }

    return next();
  };

  return { authenticate, authorize };
}

module.exports = { createAuthMiddleware };
