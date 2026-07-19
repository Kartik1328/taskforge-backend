# TaskForge Backend

REST API for TaskForge — a role-based task management app. Node.js/Express on top of MySQL.

## Tech Stack

- **Runtime**: Node.js (ESM), Express 5
- **Database**: MySQL (via `mysql2`), parameterized queries + JOINs, one stored procedure
- **Auth**: JWT (`jsonwebtoken`) + bcrypt password hashing
- **Real-time**: Socket.IO, JWT-authenticated, for live task updates
- **Validation**: `express-validator`
- **Logging**: Morgan
- **Testing**: Jest + Supertest (integration tests against a real MySQL DB)
- **Containerization**: Dockerfile

## Architecture

```
server.js                 # entrypoint — boots the HTTP server + Socket.IO
src/
  app.js                  # Express app: middleware + route mounting
  config/
    db.js                  # mysql2 connection pool
    socket.js               # Socket.IO server: JWT auth, per-user/admin rooms
  routes/                  # route -> controller wiring, per resource
  controllers/              # request/response handling, authorization checks
  models/                  # SQL queries (parameterized), one per table
  middleware/
    authMiddleware.js       # protect (JWT) / authorize (role check)
    validators.js           # express-validator rule sets
    errorMiddleware.js      # central error handler
  utils/
    ApiError.js             # thrown to short-circuit into errorMiddleware
    asyncHandler.js          # wraps async route handlers, forwards rejections to next()
    taskEvents.js            # emits task:* Socket.IO events to the right rooms
  sql/schema.sql            # table definitions + GetUserTasks stored procedure
tests/                     # Jest + Supertest integration tests
Dockerfile                 # container image for the API
```

Every route mounted under `/api/tasks` and `/api/users` is gated by `protect` (valid JWT required); `/api/users` additionally requires the `admin` role via `authorize('admin')`. Task ownership (assignee or creator) is checked per-request in the controller, not just by role.

**Response shape** — all endpoints return a consistent envelope:

```json
{ "success": true, "message": "Human-readable summary", "data": { } }
```

On error (thrown via `ApiError` or an uncaught exception), `errorMiddleware` returns:

```json
{ "success": false, "message": "What went wrong" }
```

## Getting Started

### Prerequisites

- Node.js 18+
- A running MySQL server

### Setup

```bash
npm install
cp .env.example .env   # then fill in the values below
```

### Environment Variables

| Variable         | Description                                      | Example                  |
|-------------------|---------------------------------------------------|---------------------------|
| `PORT`            | Port the API listens on                           | `5000`                    |
| `DB_HOST`         | MySQL host                                         | `localhost`                |
| `DB_USER`         | MySQL user                                         | `root`                     |
| `DB_PASSWORD`     | MySQL password                                     | *(your password)*           |
| `DB_NAME`         | MySQL database name                                | `taskforge`                 |
| `JWT_SECRET`      | Secret used to sign JWTs                           | a long random string        |
| `JWT_EXPIRES_IN`  | JWT lifetime                                       | `7d`                        |
| `ID_ENCRYPTION_KEY` | Secret used to encrypt database ids in API responses (see [ID Encryption](#id-encryption)) | a long random string |
| `CLIENT_URL`      | Allowed CORS origin (the frontend's URL)           | `http://localhost:5173`     |

### Database

Create the database, then load the schema (tables + the `GetUserTasks` stored procedure):

```bash
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS taskforge"
mysql -u root -p taskforge < src/sql/schema.sql
```

### Run

```bash
npm run dev     # nodemon, auto-restart on change
npm start        # plain node
```

The API is available at `http://localhost:<PORT>/api`. `GET /api/health` returns `{ "status": "ok" }` once it's up.

### Test

Jest + Supertest, run as integration tests against a real MySQL database (the one configured in `.env`) — each suite registers its own users/tasks through the API and cleans them up in `afterAll`.

```bash
npm test
```

21 tests across 4 suites:

| Suite | Covers |
|---|---|
| `tests/auth.test.js` | Register + return token; duplicate email rejected (409); login with correct/wrong credentials; validation failure on register (400) |
| `tests/tasks.test.js` | Create requires auth (401); non-admin create is force-assigned to self; admin can assign to others; non-admin `GET /tasks` is scoped to their own tasks (via the `GetUserTasks` stored procedure); pagination on both the stored-procedure and dynamic-query paths; non-owner update forbidden (403); delete + confirm 404 on re-fetch |
| `tests/users.test.js` | List requires auth (401); non-admin forbidden (403); admin can list, passwords excluded; pagination |
| `tests/sockets.test.js` | Socket connection rejected without a valid JWT; `task:created`/`task:updated`/`task:deleted` are emitted to the acting user |

## ID Encryption

Database primary keys (`tasks.id`, `users.id`, and the `assignee_id`/`created_by` fields on a task) are auto-incrementing integers. Returning those raw values in API responses leaks information a client has no business knowing:

- **Enumeration / IDOR**: sequential ids invite a client to just increment a number (`/tasks/12`, `/tasks/13`, ...) and probe for other users' tasks, relying on authorization checks alone to hold the line.
- **Business metadata leakage**: a raw id reveals roughly how many tasks or users exist and the order they were created in.

So every id that leaves the server in a response is encrypted into an opaque token, and every id a client sends back in is decrypted before it touches a query:

- **Where it's applied on the way out**: `task.id`, `task.assignee_id`, `task.created_by` on every task response (`GET /tasks`, `GET /tasks/:id`, `POST /tasks`, `PUT /tasks/:id`), `user.id` on every user response (`GET /users`, register, login), and the `task:created`/`task:updated`/`task:deleted` Socket.IO event payloads (which mirror the REST shape).
- **Where it's decrypted on the way in**: the `:id` route param on `GET|PUT|DELETE /tasks/:id` (via a `router.param('id', ...)` hook in `taskRoutes.js`), and the `assigneeId` body field on `POST /tasks` / `PUT /tasks/:id`.
- **Implementation** (`src/utils/idCipher.js`): AES-256-CBC, encrypt-then-MAC (an HMAC-SHA256 tag over the ciphertext guards against tampering), with a **deterministic, HMAC-derived IV** rather than a random one — so the same database id always encrypts to the same token. That matters because clients treat the encrypted id as *the* id: it needs to stay stable across requests (bookmarkable URLs, list/detail responses referring to the same task, client-side caching/deduping), not just be reversible. A malformed, tampered, or foreign token fails decryption and returns `400 Invalid id` rather than reaching the database.
- **Not covered**: the numeric `id` inside a signed JWT (used internally for Socket.IO room routing and `req.user`) is left as-is — a JWT is already opaque to anyone without the secret, and decoding it only reveals a user's own id, not another resource's.

This only requires the `ID_ENCRYPTION_KEY` env var (32-byte key material is derived from it via SHA-256); no database schema change was needed.

## API Reference

All endpoints are prefixed with `/api`. Endpoints marked 🔒 require an `Authorization: Bearer <token>` header; 🔒👑 additionally requires the `admin` role.

### Auth

| Method | Endpoint             | Description                          |
|--------|------------------------|----------------------------------------|
| POST   | `/auth/register`        | Create an account, returns `{ user, token }` |
| POST   | `/auth/login`            | Authenticate, returns `{ user, token }`      |

`role` defaults to `user`; pass `role: "admin"` in the register body to create an admin account.

### Tasks 🔒

| Method | Endpoint         | Description                                                            |
|--------|--------------------|----------------------------------------------------------------------------|
| GET    | `/tasks`             | List tasks (paginated). Non-admins see only tasks assigned to them. Query params: `status`, `priority`, `search`, `sortBy` (`priority` \| `dueDate`), `page`, `limit` |
| POST   | `/tasks`             | Create a task. Non-admins can only create tasks assigned to themselves        |
| GET    | `/tasks/:id`          | Get one task (must be the assignee, creator, or an admin)                       |
| PUT    | `/tasks/:id`           | Update a task (must be the assignee, creator, or an admin). Only admins may reassign (`assigneeId`) |
| DELETE | `/tasks/:id`           | Delete a task (must be the creator or an admin)                                |

Task fields: `title` (required), `description`, `status` (`todo` \| `in_progress` \| `done`), `priority` (`low` \| `medium` \| `high`), `assigneeId`, `dueDate` (`YYYY-MM-DD`).

A non-admin's default `GET /tasks` call (no `priority`/`search` filter, default or `priority` sort) is served by the `GetUserTasks` stored procedure (see `src/sql/schema.sql`); all other filter combinations use a dynamically built, parameterized query.

### Users 🔒👑

| Method | Endpoint    | Description                                  |
|--------|---------------|--------------------------------------------------|
| GET    | `/users`        | List users (id, name, email, role, created_at) — used to populate the assignee dropdown. Paginated |

### Health

| Method | Endpoint    | Description        |
|--------|---------------|-----------------------|
| GET    | `/health`       | Liveness check `{ status: "ok" }` |

### Pagination

`GET /tasks` and `GET /users` accept `page` (default `1`) and `limit` (default `10`, capped at `100`) query params. Both return a `pagination` object alongside `data`:

```json
{
  "success": true,
  "message": "Tasks fetched successfully",
  "data": [ /* up to `limit` items */ ],
  "pagination": { "page": 1, "limit": 10, "total": 37, "totalPages": 4 }
}
```

## Real-time Updates (Socket.IO)

The server emits task events over Socket.IO so open dashboards stay in sync without polling. Connect with the same JWT used for the REST API:

```js
import { io } from 'socket.io-client';

const socket = io('http://localhost:5000', { auth: { token: jwtToken } });

socket.on('task:created', (task) => { /* add to the board */ });
socket.on('task:updated', (task) => { /* patch in place (e.g. reassignment, status change) */ });
socket.on('task:deleted', (task) => { /* remove by task.id */ });
```

The handshake is authenticated the same way `protect` authenticates REST requests — a missing or invalid token rejects the connection with `connect_error`. On connect, a socket auto-joins:
- `user:<id>` — always, so a user gets events for tasks they're the assignee or creator of
- `role:admin` — if their JWT role is `admin`, so admins see every task event

No client-side subscription/room logic is needed — the server decides who receives which event based on the same assignee/creator/admin rules the REST endpoints already enforce. On reassignment, the previous assignee also gets the `task:updated` event (so it can be removed from their board).

## Docker

A `Dockerfile` is included for building the API image (Node 20, production deps only). It expects a reachable MySQL instance and the same environment variables listed above, supplied at run time:

```bash
docker build -t taskforge-backend .
docker run -p 5000:5000 --env-file .env taskforge-backend
```

If `DB_HOST` in `.env` is `localhost`, point it at your MySQL host reachable from inside the container instead (e.g. `host.docker.internal` on Docker Desktop) — `localhost` inside the container refers to the container itself, not your host machine.
