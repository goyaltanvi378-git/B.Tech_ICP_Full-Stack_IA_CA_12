const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const ok = (res, data, message, status = 200) =>
  res.status(status).json({ success: true, data, ...(message ? { message } : {}) });

const created = (res, data, message) => ok(res, data, message, 201);

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** "-createdAt" -> { createdAt: -1 }, restricted to an allow-list */
function parseSort(sort, allowed, fallback = '-createdAt') {
  const value = sort && allowed.includes(sort.replace(/^-/, '')) ? sort : fallback;
  const field = value.replace(/^-/, '');
  return { [field]: value.startsWith('-') ? -1 : 1, _id: 1 };
}

/** Standard list response: { items, page, limit, total, totalPages } */
async function paginate(Model, filter, { page = 1, limit = 20, sort, populate, allowedSort = ['createdAt'] }) {
  let query = Model.find(filter)
    .sort(parseSort(sort, allowedSort))
    .skip((page - 1) * limit)
    .limit(limit);
  if (populate) query = query.populate(populate);
  const [items, total] = await Promise.all([query, Model.countDocuments(filter)]);
  return { items, page, limit, total, totalPages: Math.ceil(total / limit) };
}

module.exports = { asyncHandler, ok, created, escapeRegex, parseSort, paginate };
