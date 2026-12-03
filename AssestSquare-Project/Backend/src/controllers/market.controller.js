const Listing = require('../models/Listing');
const market = require('../services/market.service');
const { ok, created, paginate } = require('../utils/http');
const { maskName } = require('../utils/mask');

const property = { path: 'propertyId', select: 'title city status totalUnits unitPrice' };

exports.open = async (req, res) => {
  const q = req.valid.query;
  const result = await paginate(
    Listing,
    { status: 'OPEN', ...(q.propertyId ? { propertyId: q.propertyId } : {}) },
    { ...q, allowedSort: ['createdAt', 'pricePerUnit'], populate: [property, { path: 'sellerId', select: 'name' }] }
  );
  result.items = result.items.map((l) => ({
    _id: l._id,
    property: l.propertyId,
    units: l.units,
    pricePerUnit: l.pricePerUnit,
    total: l.units * l.pricePerUnit,
    seller: maskName(l.sellerId.name),
    isMine: String(l.sellerId._id) === String(req.user._id),
    createdAt: l.createdAt,
  }));
  return ok(res, result);
};

exports.mine = async (req, res) =>
  ok(res, await paginate(Listing, { sellerId: req.user._id }, { ...req.valid.query, populate: property }));

exports.create = async (req, res) =>
  created(res, { listing: await market.createListing(req.user, req.valid.body) }, 'Units listed');

exports.cancel = async (req, res) =>
  ok(res, { listing: await market.cancelListing(req.user, req.valid.params.id) }, 'Listing cancelled');

exports.buy = async (req, res) =>
  ok(res, { listing: await market.buyListing(req.user, req.valid.params.id) }, 'Units purchased');
