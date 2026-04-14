const { Router } = require('express');
const passport      = require('../config/passport');
const authController = require('../controllers/auth.controller');
const { authenticate }               = require('../middleware/auth');
const { loginLimiter, registerLimiter } = require('../middleware/rateLimiter');
const { validateRegister, validateLogin } = require('../middleware/validate');

const router = Router();

// ── Credentials ───────────────────────────────────────────────────────────────
router.post('/register', registerLimiter, validateRegister, authController.register);
router.post('/login',    loginLimiter,    validateLogin,    authController.login);
router.post('/refresh',                                     authController.refresh);
router.post('/logout',                                      authController.logout);

// ── Email verification ────────────────────────────────────────────────────────
router.get ('/verify-email',        authController.verifyEmail);
router.post('/resend-verification', authenticate, authController.resendVerification);

// ── Password reset ────────────────────────────────────────────────────────────
router.post('/forgot-password', authController.forgotPassword);
router.post('/reset-password',  authController.resetPassword);

// ── Google OAuth ──────────────────────────────────────────────────────────────
router.get('/google',
  passport.authenticate('google', { scope: ['profile', 'email'], session: false })
);
router.get('/google/callback',
  passport.authenticate('google', { failureRedirect: '/auth/google/failure', session: false }),
  authController.googleCallback
);
router.get('/google/failure', (_req, res) =>
  res.status(401).json({ error: 'Google authentication failed' })
);

module.exports = router;
