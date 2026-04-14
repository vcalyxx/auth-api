const bcrypt = require('bcryptjs');
const userService = require('./user.service');
const tokenService = require('./token.service');
const ApiError = require('../utils/ApiError');

const BCRYPT_ROUNDS = 12;

const register = async ({ email, password, name }) => {
  const existing = await userService.findByEmail(email);
  if (existing) throw new ApiError(409, 'Email already in use');

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const user = await userService.create({ email, passwordHash, name });

  const accessToken = tokenService.generateAccessToken(user);
  const refreshToken = await tokenService.generateRefreshToken(user.id);

  return { user, accessToken, refreshToken };
};

const login = async ({ email, password }) => {
  const user = await userService.findByEmail(email);

  // Constant-time comparison to prevent user enumeration
  const dummyHash = '$2a$12$invalidhashfortimingattackprevention000000000000000000';
  const hash = user?.password_hash ?? dummyHash;
  const isMatch = await bcrypt.compare(password, hash);

  if (!user || !user.password_hash || !isMatch) {
    throw new ApiError(401, 'Invalid credentials');
  }

  const accessToken = tokenService.generateAccessToken(user);
  const refreshToken = await tokenService.generateRefreshToken(user.id);

  const { password_hash, ...safeUser } = user;
  return { user: safeUser, accessToken, refreshToken };
};

const refreshTokens = async (refreshToken) => {
  const userId = await tokenService.verifyAndRotateRefreshToken(refreshToken);
  const user = await userService.findById(userId);

  if (!user) throw new ApiError(401, 'User not found');

  const accessToken = tokenService.generateAccessToken(user);
  const newRefreshToken = await tokenService.generateRefreshToken(userId);

  return { accessToken, refreshToken: newRefreshToken };
};

const logout = async (userId) => {
  await tokenService.invalidateAllUserTokens(userId);
};

module.exports = { register, login, refreshTokens, logout };
