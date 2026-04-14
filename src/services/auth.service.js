const bcrypt = require('bcryptjs');
const userService  = require('./user.service');
const tokenService = require('./token.service');
const emailService = require('./email.service');
const ApiError     = require('../utils/ApiError');

const BCRYPT_ROUNDS = process.env.NODE_ENV === 'test' ? 1 : 12;

const register = async ({ email, password, name }) => {
  const existing = await userService.findByEmail(email);
  if (existing) throw new ApiError(409, 'Email already in use');

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const user = await userService.create({ email, passwordHash, name });

  const accessToken  = tokenService.generateAccessToken(user);
  const refreshToken = await tokenService.generateRefreshToken(user.id);

  // Fire-and-forget — don't block registration on email delivery
  tokenService.generateEmailVerifyToken(user.id)
    .then((token) => emailService.sendVerificationEmail(user, token))
    .catch((err)  => console.error('[auth] verification email failed:', err));

  return { user, accessToken, refreshToken };
};

const login = async ({ email, password }) => {
  const user = await userService.findByEmail(email);

  // Always run bcrypt to prevent timing-based user enumeration
  const dummyHash = '$2a$12$invalidhashfortimingattackprevention000000000000000000';
  const hash      = user?.password_hash ?? dummyHash;
  const isMatch   = await bcrypt.compare(password, hash);

  if (!user || !user.password_hash || !isMatch) {
    throw new ApiError(401, 'Invalid credentials');
  }

  const accessToken  = tokenService.generateAccessToken(user);
  const refreshToken = await tokenService.generateRefreshToken(user.id);

  const { password_hash, ...safeUser } = user;
  return { user: safeUser, accessToken, refreshToken };
};

const refreshTokens = async (refreshToken) => {
  const userId = await tokenService.verifyAndRotateRefreshToken(refreshToken)
    .catch(() => { throw new ApiError(401, 'Invalid or expired refresh token'); });
  const user   = await userService.findById(userId);

  if (!user) throw new ApiError(401, 'User not found');

  const accessToken    = tokenService.generateAccessToken(user);
  const newRefreshToken = await tokenService.generateRefreshToken(userId);

  return { accessToken, refreshToken: newRefreshToken };
};

const logout = async (userId) => {
  await tokenService.invalidateAllUserTokens(userId);
};

const verifyEmail = async (token) => {
  const userId = await tokenService.verifyEmailToken(token)
    .catch(() => { throw new ApiError(400, 'Invalid or expired verification link'); });
  await userService.markEmailVerified(userId);
};

const resendVerification = async (userId) => {
  const user = await userService.findById(userId);
  if (!user)          throw new ApiError(404, 'User not found');
  if (user.is_verified) throw new ApiError(400, 'Email is already verified');

  const token = await tokenService.generateEmailVerifyToken(userId);
  await emailService.sendVerificationEmail(user, token);
};

const forgotPassword = async (email) => {
  const user = await userService.findByEmail(email);
  // Return silently — prevents email enumeration
  if (!user || !user.password_hash) return;

  const token = await tokenService.generatePasswordResetToken(user.id);
  await emailService.sendPasswordResetEmail(user, token);
};

const resetPassword = async (token, newPassword) => {
  const userId = await tokenService.verifyPasswordResetToken(token)
    .catch(() => { throw new ApiError(400, 'Invalid or expired reset link'); });

  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await userService.updatePassword(userId, passwordHash);

  // Force re-login on all devices after password change
  await tokenService.invalidateAllUserTokens(userId);
};

module.exports = {
  register,
  login,
  refreshTokens,
  logout,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
};
