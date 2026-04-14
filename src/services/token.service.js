const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');
const redisClient = require('../config/redis');

const REFRESH_PREFIX = 'refresh_token:';
const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

const generateAccessToken = (user) =>
  jwt.sign(
    { sub: user.id, email: user.email },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: process.env.JWT_ACCESS_EXPIRES_IN }
  );

const generateRefreshToken = async (userId) => {
  const jti = uuidv4();
  const token = jwt.sign(
    { sub: userId, jti },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN }
  );

  const hash = crypto.createHash('sha256').update(token).digest('hex');
  await redisClient.setEx(`${REFRESH_PREFIX}${userId}:${jti}`, REFRESH_TTL_SECONDS, hash);

  return token;
};

const verifyAccessToken = (token) =>
  jwt.verify(token, process.env.JWT_ACCESS_SECRET);

const verifyAndRotateRefreshToken = async (token) => {
  // Throws if expired or malformed
  const payload = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
  const { sub: userId, jti } = payload;

  const key = `${REFRESH_PREFIX}${userId}:${jti}`;
  const storedHash = await redisClient.get(key);

  if (!storedHash) {
    // Token already used or never issued — possible theft
    await invalidateAllUserTokens(userId);
    throw new Error('Refresh token reuse detected');
  }

  const incomingHash = crypto.createHash('sha256').update(token).digest('hex');
  if (incomingHash !== storedHash) {
    await invalidateAllUserTokens(userId);
    throw new Error('Refresh token mismatch');
  }

  // Revoke consumed token (rotation: one-time use)
  await redisClient.del(key);

  return userId;
};

const invalidateAllUserTokens = async (userId) => {
  const keys = await redisClient.keys(`${REFRESH_PREFIX}${userId}:*`);
  if (keys.length > 0) await redisClient.del(keys);
};

module.exports = {
  generateAccessToken,
  generateRefreshToken,
  verifyAccessToken,
  verifyAndRotateRefreshToken,
  invalidateAllUserTokens,
};
