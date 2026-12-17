# Secure Connect Communication Platform

A complete Web Dev III Lab 4 project built with Node.js, Express, JWT, bcrypt, dotenv, Socket.IO, EventEmitter, and file-based JSON persistence.

## Features

- Secure signup and login with 12-round bcrypt password hashing
- Stateless JWT authentication with expiration, issuer, and audience checks
- Protected API routes and admin-only role-based access control (RBAC)
- Personal Notes API with create, read, update, and delete operations
- Authenticated Socket.IO rooms, message history, typing status, and rate limiting
- Node.js EventEmitter activity logs for registrations, logins, notes, and chat
- Responsive browser interface for authentication, notes, chat, and admin users
- Automated integration test covering the complete API and Socket.IO flow

## Quick start

Requirements: Node.js 20 or newer.

```bash
npm install
copy .env.example .env
npm start
```

Open [http://localhost:5055](http://localhost:5055).

Before deploying, replace `JWT_SECRET` in `.env` with a long random value. The local JSON database is created automatically at `data/database.json` and is ignored by Git.

## Create an administrator

Set `ADMIN_USERNAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` in `.env`, then run:

```bash
npm run seed:admin
```

The admin can sign in through the same web interface and access the registered-users panel.

## API routes

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Service health check |
| `POST` | `/api/auth/signup` | Public | Register a user |
| `POST` | `/api/auth/login` | Public | Return a JWT |
| `GET` | `/api/auth/me` | JWT | Return the signed-in user |
| `GET` | `/api/protected` | JWT | Demonstrate a protected resource |
| `GET` | `/api/admin/users` | Admin JWT | Demonstrate RBAC |
| `GET` | `/api/notes` | JWT | List the user's notes |
| `POST` | `/api/notes` | JWT | Create a note |
| `GET` | `/api/notes/:id` | JWT | Read one owned note |
| `PUT` | `/api/notes/:id` | JWT | Update one owned note |
| `DELETE` | `/api/notes/:id` | JWT | Delete one owned note |

Send the JWT in an authorization header:

```text
Authorization: Bearer YOUR_TOKEN
```

Example signup body:

```json
{
  "username": "victor",
  "email": "victor@example.com",
  "password": "strong-pass-123"
}
```

Example note body:

```json
{
  "title": "My First Note",
  "content": "This is my first note for Web Dev III."
}
```

## Socket.IO events

Connect with the JWT in the Socket.IO authentication object:

```js
const socket = io({ auth: { token: "YOUR_TOKEN" } });
```

- Client emits `join-room` with `{ room }`.
- Client emits `chat-message` with `{ room, content }`.
- Client emits `typing` with `{ room }`.
- Server emits `chat-message`, `system-message`, `typing`, and `chat-ready`.

## Verify the project

```bash
npm test
```

The test starts the app on an available local port and verifies signup, duplicate handling, login, rejected unauthenticated access, protected access, Notes CRUD, RBAC, an authenticated Socket.IO connection, room joining, message delivery, and EventEmitter logs.

## Project structure

```text
public/                 Browser interface
src/app.js              Express and Socket.IO composition
src/chat.js             Authenticated real-time communication
src/database.js         Serialized JSON persistence
src/middleware/         JWT authorization and rate limiting
src/routes/             Auth, notes, protected, and admin APIs
src/scripts/            Admin seeding command
test/                   End-to-end integration test
server.js               Application entry point
```

## Security notes

- Signup always creates a regular user; clients cannot grant themselves admin access.
- Password hashes and JWT secrets are never returned by the API.
- Notes are filtered by the authenticated owner's ID on every operation.
- Socket.IO rejects unauthenticated connections and validates rooms and message sizes.
- Authentication attempts and chat messages are rate limited.
- Production startup rejects short JWT secrets.

For a larger deployment, replace the JSON database with MongoDB and serve the app behind HTTPS.
