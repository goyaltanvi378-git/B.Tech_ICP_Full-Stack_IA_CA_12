const Settings = require('../models/Settings');
const env = require('../config/env');

const getSettings = (session = null) =>
  Settings.findOneAndUpdate(
    { key: 'global' },
    { $setOnInsert: { ...env.defaults } },
    { upsert: true, new: true, session, timestamps: false }
  );

module.exports = { getSettings };
