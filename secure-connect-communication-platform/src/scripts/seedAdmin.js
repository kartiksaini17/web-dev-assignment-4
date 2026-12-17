const bcrypt = require('bcrypt');
const crypto = require('crypto');
const { buildConfig } = require('../config');
const { JsonDatabase } = require('../database');

async function seedAdmin() {
  const username = (process.env.ADMIN_USERNAME || '').trim();
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';

  if (!username || !email || password.length < 12) {
    throw new Error(
      'Set ADMIN_USERNAME, ADMIN_EMAIL, and an ADMIN_PASSWORD with at least 12 characters.',
    );
  }

  const config = buildConfig();
  const database = new JsonDatabase(config.databasePath);
  await database.init();
  const passwordHash = await bcrypt.hash(password, 12);

  const admin = await database.mutate((data) => {
    const existing = data.users.find((user) => user.email.toLowerCase() === email);
    if (existing) {
      existing.username = username;
      existing.passwordHash = passwordHash;
      existing.role = 'admin';
      return existing;
    }

    const user = {
      id: crypto.randomUUID(),
      username,
      email,
      passwordHash,
      role: 'admin',
      createdAt: new Date().toISOString(),
    };
    data.users.push(user);
    return user;
  });

  console.log(`Admin ready: ${admin.email}`);
}

seedAdmin().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
