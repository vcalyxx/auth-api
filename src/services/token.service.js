const jwt = require('jsonwebtoken');
const { randomUUID, randomBytes, createHash } = require('crypto');
const redisClient = require('../config/redis');

const REFRESH_PREFIX = 'refresh_token:';
const VERIFY_PREFIX  = 'email_verify:';
const RESET_PREFIX   = 'password_reset:';

const REFRESH_TTL = 7 * 24 * 60 * 60; // 7 days
const VERIFY_TTL  = 24 * 60 * 60;      // 24 hours
const RESET_TTL   = 60 * 60;           // 1 hour

// ── Access / Refresh JWT ──────────────────────────────────────────────────────

const generateAccessToken = (user) =>
  jwt.sign(
    { sub: user.id, email: user.email, role: user.role ?? 'user' },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: process.env.JWT_ACCESS_EXPIRES_IN }
  );

const generateRefreshToken = async (userId) => {
  const jti = randomUUID();
  const token = jwt.sign(
    { sub: userId, jti },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN }
  );

  const hash = createHash('sha256').update(token).digest('hex');
  await redisClient.setEx(`${REFRESH_PREFIX}${userId}:${jti}`, REFRESH_TTL, hash);

  return token;
};

const verifyAccessToken = (token) =>
  jwt.verify(token, process.env.JWT_ACCESS_SECRET);

const verifyAndRotateRefreshToken = async (token) => {
  const payload = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
  const { sub: userId, jti } = payload;

  const key = `${REFRESH_PREFIX}${userId}:${jti}`;
  const storedHash = await redisClient.get(key);

  if (!storedHash) {
    await invalidateAllUserTokens(userId);
    throw new Error('Refresh token reuse detected');
  }

  const incomingHash = createHash('sha256').update(token).digest('hex');
  if (incomingHash !== storedHash) {
    await invalidateAllUserTokens(userId);
    throw new Error('Refresh token mismatch');
  }

  await redisClient.del(key);
  return userId;
};

const invalidateAllUserTokens = async (userId) => {
  const keys = await redisClient.keys(`${REFRESH_PREFIX}${userId}:*`);
  if (keys.length > 0) await redisClient.del(keys);
};

// ── Email verification ────────────────────────────────────────────────────────

const generateEmailVerifyToken = async (userId) => {
  const token = randomBytes(32).toString('hex');
  const hash = createHash('sha256').update(token).digest('hex');
  await redisClient.setEx(`${VERIFY_PREFIX}${hash}`, VERIFY_TTL, userId);
  return token;
};

const verifyEmailToken = async (token) => {
  const hash = createHash('sha256').update(token).digest('hex');
  const key = `${VERIFY_PREFIX}${hash}`;
  const userId = await redisClient.get(key);
  if (!userId) throw new Error('Invalid or expired verification token');
  await redisClient.del(key);
  return userId;
};

// ── Password reset ────────────────────────────────────────────────────────────

const generatePasswordResetToken = async (userId) => {
  const token = randomBytes(32).toString('hex');
  const hash = createHash('sha256').update(token).digest('hex');
  await redisClient.setEx(`${RESET_PREFIX}${hash}`, RESET_TTL, userId);
  return token;
};

const verifyPasswordResetToken = async (token) => {
  const hash = createHash('sha256').update(token).digest('hex');
  const key = `${RESET_PREFIX}${hash}`;
  const userId = await redisClient.get(key);
  if (!userId) throw new Error('Invalid or expired reset token');
  await redisClient.del(key);
  return userId;
};

module.exports = {
  generateAccessToken,
  generateRefreshToken,
  verifyAccessToken,
  verifyAndRotateRefreshToken,
  invalidateAllUserTokens,
  generateEmailVerifyToken,
  verifyEmailToken,
  generatePasswordResetToken,
  verifyPasswordResetToken,
};
