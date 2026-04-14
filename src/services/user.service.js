const pool = require('../config/db');

const PUBLIC_FIELDS = 'id, email, name, avatar_url, role, is_verified, created_at';

const findById = async (id) => {
  const { rows } = await pool.query(
    `SELECT ${PUBLIC_FIELDS} FROM users WHERE id = $1`,
    [id]
  );
  return rows[0] ?? null;
};

const findByEmail = async (email) => {
  const { rows } = await pool.query(
    'SELECT * FROM users WHERE email = $1',
    [email.toLowerCase()]
  );
  return rows[0] ?? null;
};

const create = async ({ email, passwordHash, name }) => {
  const { rows } = await pool.query(
    `INSERT INTO users (email, password_hash, name)
     VALUES ($1, $2, $3)
     RETURNING ${PUBLIC_FIELDS}`,
    [email.toLowerCase(), passwordHash, name ?? null]
  );
  return rows[0];
};

const markEmailVerified = async (id) => {
  await pool.query(
    'UPDATE users SET is_verified = true, updated_at = NOW() WHERE id = $1',
    [id]
  );
};

const updatePassword = async (id, passwordHash) => {
  await pool.query(
    'UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2',
    [passwordHash, id]
  );
};

const findAll = async () => {
  const { rows } = await pool.query(
    `SELECT ${PUBLIC_FIELDS} FROM users ORDER BY created_at DESC`
  );
  return rows;
};

const updateRole = async (id, role) => {
  const { rows } = await pool.query(
    `UPDATE users SET role = $1, updated_at = NOW()
     WHERE id = $2
     RETURNING id, email, name, role`,
    [role, id]
  );
  return rows[0] ?? null;
};

const findOrCreateGoogleUser = async (profile) => {
  const email     = profile.emails?.[0]?.value ?? null;
  const googleId  = profile.id;
  const name      = profile.displayName ?? null;
  const avatarUrl = profile.photos?.[0]?.value ?? null;

  const { rows: existing } = await pool.query(
    `SELECT ${PUBLIC_FIELDS} FROM users WHERE google_id = $1`,
    [googleId]
  );
  if (existing[0]) return existing[0];

  if (email) {
    const byEmail = await findByEmail(email);
    if (byEmail) {
      const { rows: linked } = await pool.query(
        `UPDATE users
            SET google_id = $1, avatar_url = COALESCE(avatar_url, $2), updated_at = NOW()
          WHERE id = $3
          RETURNING ${PUBLIC_FIELDS}`,
        [googleId, avatarUrl, byEmail.id]
      );
      return linked[0];
    }
  }

  const { rows: created } = await pool.query(
    `INSERT INTO users (email, google_id, name, avatar_url, is_verified)
     VALUES ($1, $2, $3, $4, true)
     RETURNING ${PUBLIC_FIELDS}`,
    [email, googleId, name, avatarUrl]
  );
  return created[0];
};

module.exports = {
  findById,
  findByEmail,
  create,
  markEmailVerified,
  updatePassword,
  findAll,
  updateRole,
  findOrCreateGoogleUser,
};
