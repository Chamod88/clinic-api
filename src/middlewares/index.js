const { protect, authorize, optionalAuth } = require('./auth');
const { errorHandler, notFound } = require('./error');
const asyncHandler = require('./async');

module.exports = {
  protect,
  authorize,
  optionalAuth,
  errorHandler,
  notFound,
  asyncHandler
};
