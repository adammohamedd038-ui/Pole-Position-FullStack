const nodemailer = require('nodemailer');
const config = require('../platform-config');

let transporter;

// True when .env has SMTP settings. Without them nothing is delivered anywhere.
function isConfigured() {
  return Boolean(config.smtp.host);
}

function getTransporter() {
  if (transporter === undefined) {
    transporter = config.smtp.host
      ? nodemailer.createTransport({
          host: config.smtp.host,
          port: config.smtp.port,
          secure: config.smtp.port === 465,
          auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
        })
      : null;
  }
  return transporter;
}

// Without SMTP settings, the email is only printed in the console (good for development).
// sent:false means nothing left the machine, so the caller can retry later.
async function send(to, subject, body) {
  const t = getTransporter();
  if (!t) {
    if (!config.isTest) console.log(`[mail:dev] to=${to} subject="${subject}"`);
    return { sent: false };
  }
  await t.sendMail({ from: config.smtp.from, to, subject, text: body });
  return { sent: true };
}

module.exports = { send, isConfigured };
