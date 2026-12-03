const Property = require('../models/Property');
const ApiError = require('../utils/ApiError');
const { asyncHandler } = require('../utils/http');
const { assertCanManage } = require('../services/property.service');

const loadProperty = asyncHandler(async (req, _res, next) => {
  const property = await Property.findById(req.params.id);
  if (!property) throw ApiError.notFound('Property not found');
  req.property = property;
  next();
});

/** Admin, or the broker who owns the property. Use after loadProperty. */
const requireOwnership = (req, _res, next) => {
  assertCanManage(req.user, req.property);
  next();
};

module.exports = { loadProperty, requireOwnership };
