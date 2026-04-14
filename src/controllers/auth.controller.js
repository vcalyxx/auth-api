const jwt = require('jsonwebtoken');
const authService  = require('../services/auth.service');
const tokenService = require('../services/token.service');
const asyncHandler = require('../utils/asyncHandler');

const REFRESH_COOKIE = 'refresh_token';

const cookieOptions = () => ({
  httpOnly: true,
  secure:   process.env.NODE_ENV === 'production',
  sameSite: 'strict',
  maxAge:   7 * 24 * 60 * 60 * 1000,
});

// ── Auth ──────────────────────────────────────────────────────────────────────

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

// ── Email verification ────────────────────────────────────────────────────────

const verifyEmail = asyncHandler(async (req, res) => {
  const { token } = req.query;
  if (!token) return res.status(400).json({ error: 'Verification token required' });

  await authService.verifyEmail(token);
  res.json({ message: 'Email verified successfully' });
});

const resendVerification = asyncHandler(async (req, res) => {
  await authService.resendVerification(req.user.id);
  res.json({ message: 'Verification email sent' });
});

// ── Password reset ────────────────────────────────────────────────────────────

const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: 'Email is required' });

  await authService.forgotPassword(email);
  // Always respond the same way to prevent email enumeration
  res.json({ message: 'If that email exists, a reset link has been sent' });
});

const resetPassword = asyncHandler(async (req, res) => {
  const { token, password } = req.body;
  if (!token || !password) {
    return res.status(400).json({ error: 'Token and new password are required' });
  }

  await authService.resetPassword(token, password);
  res.json({ message: 'Password reset successfully. Please log in again.' });
});

// ── Google OAuth ──────────────────────────────────────────────────────────────

const googleCallback = asyncHandler(async (req, res) => {
  const accessToken  = tokenService.generateAccessToken(req.user);
  const refreshToken = await tokenService.generateRefreshToken(req.user.id);

  res.cookie(REFRESH_COOKIE, refreshToken, cookieOptions());

  const clientUrl = process.env.CLIENT_URL || 'http://localhost:3000';
  res.redirect(`${clientUrl}/auth/callback?token=${accessToken}`);
});

module.exports = {
  register,
  login,
  refresh,
  logout,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  googleCallback,
};
