'use strict';

// One place that reads process.env, so every other module gets a typed value
// instead of touching strings in the middle of the code.
require('dotenv').config();

function bool(value, fallback = false) {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

function int(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

const env = {
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: int(process.env.DB_PORT, 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'pole_position',
    connectionLimit: int(process.env.DB_CONNECTION_LIMIT, 10),
    ssl: bool(process.env.DB_SSL, false),
    // A managed database can hand out a CA certificate. With DB_SSL_CA the chain
    // is verified properly; DB_SSL_REJECT_UNAUTHORIZED=false accepts a provider
    // that terminates TLS with its own certificate.
    sslCa: process.env.DB_SSL_CA || '',
    sslRejectUnauthorized: bool(process.env.DB_SSL_REJECT_UNAUTHORIZED, true),
  },

};

module.exports = env;
