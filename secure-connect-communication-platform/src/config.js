const path = require('path');
const dotenv = require('dotenv');

dotenv.config();

const rootDirectory = path.resolve(__dirname, '..');

function buildConfig(overrides = {}) {
  const port = Number(overrides.port ?? process.env.PORT ?? 5055);
  const jwtSecret =
    overrides.jwtSecret ??
    process.env.JWT_SECRET ??
    'development-only-secret-change-before-deployment';

  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error('PORT must be a valid port number.');
  }

  if (process.env.NODE_ENV === 'production' && jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must contain at least 32 characters in production.');
  }

  return {
    port,
    jwtSecret,
    jwtExpiresIn:
      overrides.jwtExpiresIn ?? process.env.JWT_EXPIRES_IN ?? '1h',
    jwtIssuer: 'secure-connect-platform',
    jwtAudience: 'secure-connect-users',
    databasePath: path.resolve(
      rootDirectory,
      overrides.databasePath ??
        process.env.DATABASE_PATH ??
        path.join('data', 'database.json'),
    ),
  };
}

module.exports = { buildConfig };
