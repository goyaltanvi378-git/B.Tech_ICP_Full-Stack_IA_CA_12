const AuditLog = require('../models/AuditLog');

/** Record who did what (admin actions). Pass the session when inside a transaction. */
const audit = (actorId, action, targetType, targetId, meta, session = null) =>
  AuditLog.create([{ actorId, action, targetType, targetId, meta }], { session });

module.exports = { audit };
