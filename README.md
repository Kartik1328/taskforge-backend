# TaskForge Backend

REST API for TaskForge — a role-based task management app. Node.js/Express on top of MySQL.

## Tech Stack

- **Runtime**: Node.js (ESM), Express 5
- **Database**: MySQL (via `mysql2`), parameterized queries + JOINs, one stored procedure
- **Auth**: JWT (`jsonwebtoken`) + bcrypt password hashing
- **Validation**: `express-validator`
- **Logging**: Morgan
- **Testing**: Jest + Supertest (integration tests against a real MySQL DB)

## Architecture

```
server.js                 # entrypoint — boots the HTTP server
src/
  app.js                  # Express app: middleware + route mounting
  config/db.js             # mysql2 connection pool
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
  sql/schema.sql            # table definitions + GetUserTasks stored procedure
tests/                     # Jest + Supertest integration tests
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

Tests run as integration tests against a real MySQL database (the one configured in `.env`) — each suite registers its own users/tasks through the API and cleans them up in `afterAll`.

```bash
npm test
```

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
| GET    | `/tasks`             | List tasks. Non-admins see only tasks assigned to them. Query params: `status`, `priority`, `search`, `sortBy` (`priority` \| `dueDate`) |
| POST   | `/tasks`             | Create a task. Non-admins can only create tasks assigned to themselves        |
| GET    | `/tasks/:id`          | Get one task (must be the assignee, creator, or an admin)                       |
| PUT    | `/tasks/:id`           | Update a task (must be the assignee, creator, or an admin). Only admins may reassign (`assigneeId`) |
| DELETE | `/tasks/:id`           | Delete a task (must be the creator or an admin)                                |

Task fields: `title` (required), `description`, `status` (`todo` \| `in_progress` \| `done`), `priority` (`low` \| `medium` \| `high`), `assigneeId`, `dueDate` (`YYYY-MM-DD`).

A non-admin's default `GET /tasks` call (no `priority`/`search` filter, default or `priority` sort) is served by the `GetUserTasks` stored procedure (see `src/sql/schema.sql`); all other filter combinations use a dynamically built, parameterized query.

### Users 🔒👑

| Method | Endpoint    | Description                                  |
|--------|---------------|--------------------------------------------------|
| GET    | `/users`        | List all users (id, name, email, role, created_at) — used to populate the assignee dropdown |

### Health

| Method | Endpoint    | Description        |
|--------|---------------|-----------------------|
| GET    | `/health`       | Liveness check `{ status: "ok" }` |
