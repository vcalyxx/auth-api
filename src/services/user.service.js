const pool = require('../config/db');

const findById = async (id) => {
  const { rows } = await pool.query(
    'SELECT id, email, name, avatar_url, created_at FROM users WHERE id = $1',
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
     RETURNING id, email, name, created_at`,
    [email.toLowerCase(), passwordHash, name ?? null]
  );
  return rows[0];
};

const findOrCreateGoogleUser = async (profile) => {
  const email = profile.emails?.[0]?.value ?? null;
  const googleId = profile.id;
  const name = profile.displayName ?? null;
  const avatarUrl = profile.photos?.[0]?.value ?? null;

  // Return existing Google-linked account
  const { rows: existing } = await pool.query(
    'SELECT id, email, name, avatar_url FROM users WHERE google_id = $1',
    [googleId]
  );
  if (existing[0]) return existing[0];

  // Link Google identity to an existing email account
  if (email) {
    const byEmail = await findByEmail(email);
    if (byEmail) {
      const { rows: linked } = await pool.query(
        `UPDATE users
            SET google_id = $1, avatar_url = COALESCE(avatar_url, $2), updated_at = NOW()
          WHERE id = $3
          RETURNING id, email, name, avatar_url`,
        [googleId, avatarUrl, byEmail.id]
      );
      return linked[0];
    }
  }

  // Create brand-new user
  const { rows: created } = await pool.query(
    `INSERT INTO users (email, google_id, name, avatar_url)
     VALUES ($1, $2, $3, $4)
     RETURNING id, email, name, avatar_url`,
    [email, googleId, name, avatarUrl]
  );
  return created[0];
};

module.exports = { findById, findByEmail, create, findOrCreateGoogleUser };
