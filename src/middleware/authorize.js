const ApiError = require('../utils/ApiError');

/**
 * Role-based access control middleware.
 * Must be used after the `authenticate` middleware.
 *
 * @param {...string} roles - Allowed roles (e.g. 'admin', 'user')
 */
const authorize = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user?.role)) {
    return next(new ApiError(403, 'Insufficient permissions'));
  }
  next();
};

module.exports = { authorize };
