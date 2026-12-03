const Notification = require('../models/Notification');
const User = require('../models/User');
const { sendMail, mailEnabled } = require('./mail.service');

/** Create in-app notifications. Pass the session when inside a transaction. */
async function notify(entries, session = null) {
  const docs = entries.filter((n) => n.userId);
  if (!docs.length) return;
  await Notification.create(docs, { session, ordered: true });
}

/** Optional email copy, sent AFTER the transaction commits (fire and forget) */
function emailUsers(userIds, subject, text) {
  if (!mailEnabled) return;
  User.find({ _id: { $in: userIds } })
    .select('email')
    .then((users) => Promise.all(users.map((u) => sendMail(u.email, subject, text))))
    .catch((err) => console.error('Notification email failed:', err.message));
}

const adminIds = async () => (await User.find({ role: 'ADMIN', isActive: true }).select('_id')).map((a) => a._id);

async function notifyAdmins(payload) {
  await notify((await adminIds()).map((userId) => ({ userId, ...payload })));
}

module.exports = { notify, notifyAdmins, emailUsers };
