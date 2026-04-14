const request = require('supertest');
const bcrypt  = require('bcryptjs');
const jwt     = require('jsonwebtoken');
const crypto  = require('crypto');

// ── Mock infrastructure before any app module loads ───────────────────────────
jest.mock('../src/config/db', () => ({ query: jest.fn() }));
jest.mock('../src/config/redis', () => ({
  setEx: jest.fn().mockResolvedValue('OK'),
  get:   jest.fn(),
  del:   jest.fn().mockResolvedValue(1),
  keys:  jest.fn().mockResolvedValue([]),
}));
jest.mock('../src/middleware/rateLimiter', () => ({
  globalLimiter:   (_r, _s, next) => next(),
  loginLimiter:    (_r, _s, next) => next(),
  registerLimiter: (_r, _s, next) => next(),
}));
jest.mock('../src/services/email.service', () => ({
  sendVerificationEmail:  jest.fn().mockResolvedValue(undefined),
  sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
}));

const app   = require('../src/app');
const pool  = require('../src/config/db');
const redis = require('../src/config/redis');

const PASSWORD      = 'Secret123';
const PASSWORD_HASH = bcrypt.hashSync(PASSWORD, 1);

const MOCK_USER = {
  id:           '550e8400-e29b-41d4-a716-446655440000',
  email:        'test@example.com',
  name:         'Test User',
  password_hash: PASSWORD_HASH,
  avatar_url:   null,
  role:         'user',
  is_verified:  false,
  created_at:   new Date().toISOString(),
};

const SAFE_USER = (({ password_hash, ...u }) => u)(MOCK_USER);

const makeRefreshToken = () => {
  const jti   = 'test-jti-abc123';
  const token = jwt.sign(
    { sub: MOCK_USER.id, jti },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: '7d' }
  );
  const hash = crypto.createHash('sha256').update(token).digest('hex');
  return { token, hash };
};

// ── Health ────────────────────────────────────────────────────────────────────

describe('GET /health', () => {
  it('200 — returns status ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.timestamp).toBeDefined();
  });
});

// ── Register ──────────────────────────────────────────────────────────────────

describe('POST /auth/register', () => {
  beforeEach(() => redis.setEx.mockResolvedValue('OK'));

  it('201 — creates user, returns access token, sets cookie', async () => {
    pool.query
      .mockResolvedValueOnce({ rows: [] })           // findByEmail → not found
      .mockResolvedValueOnce({ rows: [SAFE_USER] }); // create → new user

    const res = await request(app)
      .post('/auth/register')
      .send({ email: 'new@example.com', password: PASSWORD, name: 'New User' });

    expect(res.status).toBe(201);
    expect(res.body.accessToken).toBeDefined();
    expect(res.body.user.password_hash).toBeUndefined();
    expect(res.headers['set-cookie']).toBeDefined();
  });

  it('409 — rejects duplicate email', async () => {
    pool.query.mockResolvedValueOnce({ rows: [MOCK_USER] });

    const res = await request(app)
      .post('/auth/register')
      .send({ email: MOCK_USER.email, password: PASSWORD });

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Email already in use');
  });

  it('400 — missing email',            () => request(app).post('/auth/register').send({ password: PASSWORD }).expect(400));
  it('400 — missing password',         () => request(app).post('/auth/register').send({ email: 'x@y.com' }).expect(400));
  it('400 — invalid email format',     () => request(app).post('/auth/register').send({ email: 'bad', password: PASSWORD }).expect(400));
  it('400 — password too short',       () => request(app).post('/auth/register').send({ email: 'x@y.com', password: 'Ab1' }).expect(400));
  it('400 — password missing uppercase', () => request(app).post('/auth/register').send({ email: 'x@y.com', password: 'alllower1' }).expect(400));
  it('400 — password missing number',  () => request(app).post('/auth/register').send({ email: 'x@y.com', password: 'NoNumbers!' }).expect(400));
});

// ── Login ─────────────────────────────────────────────────────────────────────

describe('POST /auth/login', () => {
  beforeEach(() => redis.setEx.mockResolvedValue('OK'));

  it('200 — returns access token, strips password_hash, sets cookie', async () => {
    pool.query.mockResolvedValueOnce({ rows: [MOCK_USER] });

    const res = await request(app)
      .post('/auth/login')
      .send({ email: MOCK_USER.email, password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeDefined();
    expect(res.body.user.password_hash).toBeUndefined();
    expect(res.headers['set-cookie']).toBeDefined();
  });

  it('401 — wrong password', async () => {
    pool.query.mockResolvedValueOnce({ rows: [MOCK_USER] });

    const res = await request(app)
      .post('/auth/login')
      .send({ email: MOCK_USER.email, password: 'WrongPass1' });

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Invalid credentials');
  });

  it('401 — non-existent user', async () => {
    pool.query.mockResolvedValueOnce({ rows: [] });
    const res = await request(app).post('/auth/login').send({ email: 'ghost@x.com', password: PASSWORD });
    expect(res.status).toBe(401);
  });

  it('400 — missing password', () => request(app).post('/auth/login').send({ email: MOCK_USER.email }).expect(400));
  it('400 — missing email',    () => request(app).post('/auth/login').send({ password: PASSWORD }).expect(400));
});

// ── Refresh ───────────────────────────────────────────────────────────────────

describe('POST /auth/refresh', () => {
  it('200 — rotates tokens when cookie is valid', async () => {
    const { token, hash } = makeRefreshToken();

    redis.get.mockResolvedValueOnce(hash);
    redis.del.mockResolvedValueOnce(1);
    redis.setEx.mockResolvedValue('OK');
    pool.query.mockResolvedValueOnce({ rows: [SAFE_USER] });

    const res = await request(app)
      .post('/auth/refresh')
      .set('Cookie', `refresh_token=${token}`);

    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeDefined();
    expect(res.headers['set-cookie']).toBeDefined();
  });

  it('401 — no cookie',        () => request(app).post('/auth/refresh').expect(401));
  it('401 — malformed token',  () =>
    request(app).post('/auth/refresh').set('Cookie', 'refresh_token=bad.token').expect(401)
  );

  it('401 — token not in Redis (already rotated)', async () => {
    const { token } = makeRefreshToken();
    redis.get.mockResolvedValueOnce(null);
    redis.keys.mockResolvedValueOnce([]);

    const res = await request(app)
      .post('/auth/refresh')
      .set('Cookie', `refresh_token=${token}`);

    expect(res.status).toBe(401);
  });
});

// ── Logout ────────────────────────────────────────────────────────────────────

describe('POST /auth/logout', () => {
  it('200 — clears the cookie and returns success message', async () => {
    redis.keys.mockResolvedValueOnce([]);

    const res = await request(app).post('/auth/logout');

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Logged out successfully');
    const cookies = res.headers['set-cookie'] ?? [];
    expect(cookies.some((c) => c.startsWith('refresh_token=;'))).toBe(true);
  });

  it('200 — also revokes tokens when a valid session cookie is present', async () => {
    const { token } = makeRefreshToken();
    redis.keys.mockResolvedValueOnce([`refresh_token:${MOCK_USER.id}:test-jti`]);
    redis.del.mockResolvedValueOnce(1);

    const res = await request(app)
      .post('/auth/logout')
      .set('Cookie', `refresh_token=${token}`);

    expect(res.status).toBe(200);
  });
});

// ── Email verification ────────────────────────────────────────────────────────

describe('GET /auth/verify-email', () => {
  it('200 — marks email as verified with a valid token', async () => {
    const rawToken = 'a'.repeat(64);
    const hash     = crypto.createHash('sha256').update(rawToken).digest('hex');

    redis.get.mockResolvedValueOnce(MOCK_USER.id); // verifyEmailToken
    redis.del.mockResolvedValueOnce(1);
    pool.query.mockResolvedValueOnce({ rows: [] }); // markEmailVerified

    const res = await request(app).get(`/auth/verify-email?token=${rawToken}`);

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Email verified successfully');
  });

  it('400 — invalid or expired token', async () => {
    redis.get.mockResolvedValueOnce(null); // not in Redis

    const res = await request(app).get('/auth/verify-email?token=invalidtoken');
    expect(res.status).toBe(400);
  });

  it('400 — no token query param', async () => {
    const res = await request(app).get('/auth/verify-email');
    expect(res.status).toBe(400);
  });
});

// ── Forgot password ───────────────────────────────────────────────────────────

describe('POST /auth/forgot-password', () => {
  it('200 — always responds the same (no enumeration)', async () => {
    pool.query.mockResolvedValueOnce({ rows: [] }); // user not found

    const res = await request(app)
      .post('/auth/forgot-password')
      .send({ email: 'anyone@example.com' });

    expect(res.status).toBe(200);
    expect(res.body.message).toContain('If that email exists');
  });

  it('200 — sends reset email when user exists', async () => {
    pool.query.mockResolvedValueOnce({ rows: [MOCK_USER] });
    redis.setEx.mockResolvedValueOnce('OK');

    const res = await request(app)
      .post('/auth/forgot-password')
      .send({ email: MOCK_USER.email });

    expect(res.status).toBe(200);
  });

  it('400 — missing email field', async () => {
    const res = await request(app).post('/auth/forgot-password').send({});
    expect(res.status).toBe(400);
  });
});

// ── Reset password ────────────────────────────────────────────────────────────

describe('POST /auth/reset-password', () => {
  it('200 — resets password and invalidates all sessions', async () => {
    const rawToken = 'b'.repeat(64);
    redis.get.mockResolvedValueOnce(MOCK_USER.id); // verifyPasswordResetToken
    redis.del.mockResolvedValueOnce(1);
    pool.query.mockResolvedValueOnce({ rows: [] }); // updatePassword
    redis.keys.mockResolvedValueOnce([]);            // invalidateAllUserTokens

    const res = await request(app)
      .post('/auth/reset-password')
      .send({ token: rawToken, password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.message).toContain('Password reset successfully');
  });

  it('400 — invalid reset token', async () => {
    redis.get.mockResolvedValueOnce(null);

    const res = await request(app)
      .post('/auth/reset-password')
      .send({ token: 'badtoken', password: PASSWORD });

    expect(res.status).toBe(400);
  });

  it('400 — missing fields', async () => {
    const res = await request(app).post('/auth/reset-password').send({});
    expect(res.status).toBe(400);
  });
});
