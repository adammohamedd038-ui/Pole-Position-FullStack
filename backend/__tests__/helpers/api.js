'use strict';

// Boots the real Express app on a real MySQL pool and logs in with the seeded
// accounts. Nothing is stubbed: routing, validation, SQL and the database all run.

const request = require('supertest');

// The jobs route only exists when a shared token is configured, so the suite
// always provides one. It is read back from the config, which means the tests do
// not care what backend/.env says.
if (!process.env.JOBS_TOKEN) process.env.JOBS_TOKEN = 'jest-jobs-token';

const { createApp } = require('../../src/app');
const { createDb } = require('../../src/db');
const platform = require('../../src/platform-config');
const jobsToken = platform.jobsToken;

// Passwords are set by __tests__/setup/global-setup.js.
const ACCOUNTS = {
  admin: { email: 'admin@pole.test', password: 'Admin123!' },
  staff: { email: 'staff@pole.test', password: 'Staff123!' },
  user: { email: 'user@pole.test', password: 'User1234!' },
};

function createTestApp() {
  const db = createDb();
  const live = require('../../src/platform/live-features')(db);
  const app = createApp({ db, live });
  return { app, db, api: request(app), live };
}

async function login(api, role) {
  const account = ACCOUNTS[role];
  const response = await api.post('/api/v1/auth/login').send({ email: account.email, password: account.password });
  if (response.status !== 200) {
    throw new Error(`login as ${role} failed: ${response.status} ${JSON.stringify(response.body)}`);
  }
  return response.body;
}

const bearer = token => ({ Authorization: `Bearer ${token}` });

// A real 1x1 PNG, so the upload routes get a file the image sniffer accepts.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
  'base64',
);

module.exports = { createTestApp, login, bearer, ACCOUNTS, PNG, jobsToken };
