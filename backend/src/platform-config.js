// All settings come from environment variables (see .env.example). No secrets live in the code.
const path = require('path');
const os = require('os');
require('dotenv').config();

const e = process.env;

// Cloudinary's console copies the whole line ("CLOUDINARY_URL=cloudinary://...").
// Normalise it once, here, so both the Cloudinary SDK (which reads
// process.env.CLOUDINARY_URL itself) and our own code see a clean value.
if (e.CLOUDINARY_URL) {
  const clean = String(e.CLOUDINARY_URL).trim().replace(/^CLOUDINARY_URL=/, '').replace(/^["']|["']$/g, '');
  e.CLOUDINARY_URL = clean;
}
const env = e.NODE_ENV || 'development';
const isProd = env === 'production';
const isTest = env === 'test';

// In production a missing secret must stop the server instead of silently using a weak default.
function required(name, devFallback) {
  if (e[name]) return e[name];
  if (isProd) throw new Error(`Missing required environment variable: ${name}`);
  return devFallback;
}

const port = Number(e.PORT) || 4000;
if (isProd && (!e.JWT_SECRET || e.JWT_SECRET.length < 32)) throw new Error('Set a production JWT_SECRET with at least 32 characters');

module.exports = {
  env,
  isProd,
  isTest,
  port,
  jwtSecret: required('JWT_SECRET', require('crypto').randomBytes(48).toString('hex')),
  accessTtl: e.ACCESS_TOKEN_TTL || '15m',
  refreshDays: Number(e.REFRESH_TOKEN_DAYS) || 7,
  bcryptRounds: isTest ? 4 : 12,
  corsOrigins: (e.CORS_ORIGINS || 'http://localhost:4200,http://127.0.0.1:4200').split(',').map((s) => s.trim()).filter(Boolean),
  cookieSecure: e.COOKIE_SECURE ? e.COOKIE_SECURE === 'true' : isProd,
  authRateMax: Number(e.AUTH_RATE_MAX) || 10,
  apiRateMax: Number(e.API_RATE_MAX) || 300,
  publicUrl: e.PUBLIC_URL || `http://localhost:${port}`,
  uploadDir: e.UPLOAD_DIR || path.join(isTest ? os.tmpdir() : process.cwd(), 'uploads'),
  // Cloudinary's console copies the whole line ("CLOUDINARY_URL=cloudinary://..."),
  // so accept it with or without that prefix and with or without quotes.
  cloudinaryUrl: String(e.CLOUDINARY_URL || '').trim().replace(/^CLOUDINARY_URL=/, '').replace(/^["']|["']$/g, ''),
  cloudinaryConfigured: Boolean(String(e.CLOUDINARY_URL || '').trim()),
  host: e.HOST || (isProd ? '0.0.0.0' : '127.0.0.1'),
  jobsEnabled: e.ENABLE_JOBS === 'true',
  // Nothing is emailed unless MAIL_MODE is set on purpose:
  //   off  (default) nothing leaves the machine, the job only writes a live notice
  //   demo           one message per race, only to MAIL_DEMO_TO (a test inbox)
  //   all            every active account; use only for accounts you own
  mailMode: ['off', 'demo', 'all'].includes(String(e.MAIL_MODE || '').toLowerCase())
    ? String(e.MAIL_MODE).toLowerCase()
    : 'off',
  mailDemoTo: e.MAIL_DEMO_TO || '',
  // One-origin deployment: the API also serves the built Angular app (see deploy/render.yaml).
  serveWeb: e.SERVE_WEB === '1',
  webDir: e.WEB_DIR ? path.resolve(e.WEB_DIR) : path.join(process.cwd(), 'public-web'),
  // Shared secret for the external scheduler that runs the background jobs.
  jobsToken: e.JOBS_TOKEN || '',
  smtp: {
    host: e.SMTP_HOST,
    port: Number(e.SMTP_PORT) || 587,
    user: e.SMTP_USER,
    pass: e.SMTP_PASS,
    from: e.MAIL_FROM || 'Pole Position <no-reply@pole.test>',
  },
};
