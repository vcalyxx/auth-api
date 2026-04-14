const request = require('supertest');
const jwt     = require('jsonwebtoken');

jest.mock('../src/config/db', () => ({ query: jest.fn() }));
jest.mock('../src/config/redis', () => ({
  setEx: jest.fn(),
  get:   jest.fn(),
  del:   jest.fn(),
  keys:  jest.fn(),
}));
jest.mock('../src/middleware/rateLimiter', () => ({
  globalLimiter:   (_r, _s, next) => next(),
  loginLimiter:    (_r, _s, next) => next(),
  registerLimiter: (_r, _s, next) => next(),
}));
jest.mock('../src/services/email.service', () => ({
  sendVerificationEmail:  jest.fn(),
  sendPasswordResetEmail: jest.fn(),
}));

const app  = require('../src/app');
const pool = require('../src/config/db');

const MOCK_USER = {
  id:          '550e8400-e29b-41d4-a716-446655440000',
  email:       'test@example.com',
  name:        'Test User',
  avatar_url:  null,
  role:        'user',
  is_verified: true,
  created_at:  new Date().toISOString(),
};

const ADMIN_USER = { ...MOCK_USER, id: 'admin-uuid-0000', role: 'admin' };

const makeToken = (user = MOCK_USER, opts = {}) =>
  jwt.sign(
    { sub: user.id, email: user.email, role: user.role },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: '15m', ...opts }
  );

// ── GET /users/me ─────────────────────────────────────────────────────────────

describe('GET /users/me', () => {
  it('200 — returns authenticated user profile', async () => {
    pool.query.mockResolvedValueOnce({ rows: [MOCK_USER] });

    const res = await request(app)
      .get('/users/me')
      .set('Authorization', `Bearer ${makeToken()}`);

    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(MOCK_USER.id);
    expect(res.body.user.email).toBe(MOCK_USER.email);
  });

  it('401 — no Authorization header',   () => request(app).get('/users/me').expect(401));
  it('401 — malformed Bearer token',    () =>
    request(app).get('/users/me').set('Authorization', 'Bearer bad.token').expect(401)
  );

  it('401 — expired access token', async () => {
    const expired = makeToken(MOCK_USER, { expiresIn: '0s' });
    const res = await request(app).get('/users/me').set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
  });

  it('401 — token signed with wrong secret', async () => {
    const forged = jwt.sign({ sub: MOCK_USER.id, email: MOCK_USER.email, role: 'user' }, 'wrong_secret', { expiresIn: '15m' });
    const res = await request(app).get('/users/me').set('Authorization', `Bearer ${forged}`);
    expect(res.status).toBe(401);
  });

  it('404 — valid token but user deleted from DB', async () => {
    pool.query.mockResolvedValueOnce({ rows: [] });
    const res = await request(app).get('/users/me').set('Authorization', `Bearer ${makeToken()}`);
    expect(res.status).toBe(404);
  });
});

// ── GET /admin/users ──────────────────────────────────────────────────────────

describe('GET /admin/users', () => {
  it('200 — admin can list all users', async () => {
    pool.query.mockResolvedValueOnce({ rows: [MOCK_USER, ADMIN_USER] });

    const res = await request(app)
      .get('/admin/users')
      .set('Authorization', `Bearer ${makeToken(ADMIN_USER)}`);

    expect(res.status).toBe(200);
    expect(res.body.users).toHaveLength(2);
    expect(res.body.total).toBe(2);
  });

  it('403 — regular user is denied', async () => {
    const res = await request(app)
      .get('/admin/users')
      .set('Authorization', `Bearer ${makeToken(MOCK_USER)}`);

    expect(res.status).toBe(403);
  });

  it('401 — unauthenticated request is denied', () =>
    request(app).get('/admin/users').expect(401)
  );
});

// ── PATCH /admin/users/:id/role ───────────────────────────────────────────────

describe('PATCH /admin/users/:id/role', () => {
  it('200 — admin can update a user role', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{ id: MOCK_USER.id, email: MOCK_USER.email, name: MOCK_USER.name, role: 'admin' }],
    });

    const res = await request(app)
      .patch(`/admin/users/${MOCK_USER.id}/role`)
      .set('Authorization', `Bearer ${makeToken(ADMIN_USER)}`)
      .send({ role: 'admin' });

    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('admin');
  });

  it('400 — rejects invalid role value', async () => {
    const res = await request(app)
      .patch(`/admin/users/${MOCK_USER.id}/role`)
      .set('Authorization', `Bearer ${makeToken(ADMIN_USER)}`)
      .send({ role: 'superuser' });

    expect(res.status).toBe(400);
  });

  it('403 — regular user is denied', async () => {
    const res = await request(app)
      .patch(`/admin/users/${MOCK_USER.id}/role`)
      .set('Authorization', `Bearer ${makeToken(MOCK_USER)}`)
      .send({ role: 'admin' });

    expect(res.status).toBe(403);
  });
});
