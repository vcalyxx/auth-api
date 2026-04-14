const jwt = require('jsonwebtoken');
const authService = require('../services/auth.service');
const tokenService = require('../services/token.service');
const asyncHandler = require('../utils/asyncHandler');

const REFRESH_COOKIE = 'refresh_token';

const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict',
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days in ms
});

const register = asyncHandler(async (req, res) => {
  const { email, password, name } = req.body;
  const { user, accessToken, refreshToken } = await authService.register({ email, password, name });

  res.cookie(REFRESH_COOKIE, refreshToken, cookieOptions());
  res.status(201).json({ accessToken, user });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const { user, accessToken, refreshToken } = await authService.login({ email, password });

  res.cookie(REFRESH_COOKIE, refreshToken, cookieOptions());
  res.json({ accessToken, user });
});

const refresh = asyncHandler(async (req, res) => {
  const token = req.cookies[REFRESH_COOKIE];
  if (!token) return res.status(401).json({ error: 'Refresh token required' });

  const { accessToken, refreshToken } = await authService.refreshTokens(token);

  res.cookie(REFRESH_COOKIE, refreshToken, cookieOptions());
  res.json({ accessToken });
});

const logout = asyncHandler(async (req, res) => {
  const token = req.cookies[REFRESH_COOKIE];

  if (token) {
    try {
      const payload = jwt.decode(token);
      if (payload?.sub) await authService.logout(payload.sub);
    } catch {
      // Malformed token — still clear the cookie
    }
  }

  res.clearCookie(REFRESH_COOKIE);
  res.json({ message: 'Logged out successfully' });
});

const googleCallback = asyncHandler(async (req, res) => {
  const accessToken = tokenService.generateAccessToken(req.user);
  const refreshToken = await tokenService.generateRefreshToken(req.user.id);

  res.cookie(REFRESH_COOKIE, refreshToken, cookieOptions());

  const clientUrl = process.env.CLIENT_URL || 'http://localhost:3000';
  res.redirect(`${clientUrl}/auth/callback?token=${accessToken}`);
});

module.exports = { register, login, refresh, logout, googleCallback };
