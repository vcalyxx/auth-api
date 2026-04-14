const ApiError = require('../utils/ApiError');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validateRegister = (req, res, next) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return next(new ApiError(400, 'Email and password are required'));
  }
  if (!EMAIL_RE.test(email)) {
    return next(new ApiError(400, 'Invalid email format'));
  }
  if (password.length < 8) {
    return next(new ApiError(400, 'Password must be at least 8 characters'));
  }
  if (!/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(password)) {
    return next(new ApiError(400, 'Password must contain uppercase, lowercase, and a number'));
  }

  next();
};

const validateLogin = (req, res, next) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return next(new ApiError(400, 'Email and password are required'));
  }

  next();
};

module.exports = { validateRegister, validateLogin };
