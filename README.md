# Auth API

A production-ready RESTful authentication API built with Node.js, Express, PostgreSQL, and Redis. Implements JWT-based auth with refresh token rotation, Google OAuth 2.0, and security best practices.

## Features

- **Email/Password Auth** — register and login with bcrypt-hashed passwords (cost factor 12)
- **JWT Access + Refresh Tokens** — short-lived access tokens (15m) paired with long-lived refresh tokens (7d)
- **Refresh Token Rotation** — each use issues a new token and revokes the old one; reuse detection triggers full session revocation
- **Google OAuth 2.0** — sign in with Google, with automatic account linking for existing emails
- **Secure Cookies** — refresh tokens stored in `HttpOnly`, `Secure`, `SameSite=Strict` cookies, never exposed to JavaScript
- **Rate Limiting** — per-route limits on login (10/15 min) and registration (5/hour) to prevent brute-force
- **Timing-Safe Login** — constant-time bcrypt comparison to prevent user enumeration
- **Helmet** — hardened HTTP security headers out of the box
- **Docker** — multi-stage Dockerfile with separate dev and production targets

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js 20 |
| Framework | Express 5 |
| Database | PostgreSQL 15 |
| Cache / Token Store | Redis 7 |
| Auth | JWT, Passport.js, Google OAuth 2.0 |
| Migrations | node-pg-migrate |
| Containers | Docker, Docker Compose |

## Project Structure

```
src/
├── config/
│   ├── db.js           # PostgreSQL connection pool
│   ├── redis.js        # Redis client
│   └── passport.js     # Google OAuth strategy
├── controllers/
│   ├── auth.controller.js
│   └── user.controller.js
├── middleware/
│   ├── auth.js         # JWT bearer token verification
│   ├── rateLimiter.js  # Per-route rate limiting
│   └── validate.js     # Input validation
├── routes/
│   ├── auth.routes.js
│   └── user.routes.js
├── services/
│   ├── auth.service.js    # Register, login, logout business logic
│   ├── token.service.js   # JWT generation + Redis token store
│   └── user.service.js    # User queries
├── utils/
│   ├── ApiError.js        # Custom error class
│   └── asyncHandler.js    # Async route wrapper
├── app.js
└── server.js
migrations/
└── 001_create_users.js
```

## Getting Started

### Prerequisites

- [Docker](https://www.docker.com/) and Docker Compose

### 1. Clone the repository

```bash
git clone https://github.com/vcalyxx/auth-api.git
cd auth-api
```

### 2. Configure environment variables

```bash
cp .env.example .env
# Edit .env — at minimum update JWT secrets with random values:
# openssl rand -hex 64
```

### 3. Start the containers

```bash
docker compose up --build
```

### 4. Run database migrations

```bash
docker compose exec api npm run migrate
```

The API is now live at `http://localhost:3000`.

## API Reference

### Auth

| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `POST` | `/auth/register` | Create a new account | — |
| `POST` | `/auth/login` | Login with email + password | — |
| `POST` | `/auth/refresh` | Rotate access + refresh tokens | Cookie |
| `POST` | `/auth/logout` | Revoke all refresh tokens | Cookie |
| `GET` | `/auth/google` | Start Google OAuth flow | — |
| `GET` | `/auth/google/callback` | Google OAuth callback | — |

### Users

| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `GET` | `/users/me` | Get current user profile | `Bearer <token>` |

### Examples

**POST /auth/register**
```json
// Request body
{
  "email": "user@example.com",
  "password": "Secret123",
  "name": "Jane Doe"
}

// 201 Created
{
  "accessToken": "<jwt>",
  "user": { "id": "...", "email": "...", "name": "Jane Doe", "created_at": "..." }
}
```

**POST /auth/login**
```json
// Request body
{ "email": "user@example.com", "password": "Secret123" }

// 200 OK — refresh_token set as HttpOnly cookie
{ "accessToken": "<jwt>", "user": { ... } }
```

**POST /auth/refresh**
```
// No body — reads refresh_token cookie automatically

// 200 OK — new cookie set, old token revoked
{ "accessToken": "<new-jwt>" }
```

**GET /users/me**
```
Authorization: Bearer <accessToken>

// 200 OK
{ "user": { "id": "...", "email": "...", "name": "...", "avatar_url": null, "created_at": "..." } }
```

## Token Security Model

Refresh tokens are never stored in plaintext. The flow:

1. On login/register, a signed JWT refresh token is generated with a unique `jti` (UUID).
2. A SHA-256 hash of the token is stored in Redis under `refresh_token:{userId}:{jti}` with a 7-day TTL.
3. On `/auth/refresh`, the incoming token is verified, its hash is compared against Redis, and then **deleted** (rotation).
4. A new token pair is issued. If the old token is presented again after rotation, **all sessions for that user are immediately revoked** (reuse = theft signal).

## Environment Variables

| Variable | Description |
|---|---|
| `PORT` | Server port (default: `3000`) |
| `POSTGRES_*` | PostgreSQL connection settings |
| `REDIS_HOST`, `REDIS_PORT` | Redis connection |
| `DATABASE_URL` | Full Postgres URL for `node-pg-migrate` |
| `JWT_ACCESS_SECRET` | Secret for signing access tokens |
| `JWT_REFRESH_SECRET` | Secret for signing refresh tokens (must differ) |
| `JWT_ACCESS_EXPIRES_IN` | Access token TTL (default: `15m`) |
| `JWT_REFRESH_EXPIRES_IN` | Refresh token TTL (default: `7d`) |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret |
| `GOOGLE_CALLBACK_URL` | OAuth redirect URI |
| `CLIENT_URL` | Frontend origin for CORS + OAuth redirect |

## License

MIT
