const nodemailer = require('nodemailer');
const env = require('../config/env');

const transport = env.smtp.host
  ? nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.port === 465,
      auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
    })
  : null;

/** Never throws: a mail failure must not break the request. */
async function sendMail(to, subject, text) {
  if (!transport) return false;
  try {
    await transport.sendMail({ from: env.mailFrom, to, subject, text });
    return true;
  } catch (err) {
    console.error('Mail failed:', err.message);
    return false;
  }
}

module.exports = { sendMail, mailEnabled: Boolean(transport) };
