'use strict';

// Runs before every test file (jest setupFiles), so src/platform-config.js reads
// these values instead of a developer's .env. dotenv never overwrites a variable
// that is already set, so nothing here can be replaced by backend/.env.
//
// The suite talks to a real MySQL server, on a database of its own. Point it
// somewhere else with TEST_DB_HOST / TEST_DB_PORT / TEST_DB_USER / TEST_DB_PASSWORD.

process.env.NODE_ENV = 'test';

// Load backend/.env first, so DB_PORT / DB_USER / DB_PASSWORD are the ones the
// developer actually uses (XAMPP listens on 3307, not 3306). dotenv never
// overwrites a variable that is already set, so the values below still win.
require('dotenv').config({ path: require('node:path').join(__dirname, '..', '..', '.env') });

process.env.DB_NAME = process.env.TEST_DB_NAME || 'pole_position_test';
if (process.env.TEST_DB_HOST) process.env.DB_HOST = process.env.TEST_DB_HOST;
if (process.env.TEST_DB_PORT) process.env.DB_PORT = process.env.TEST_DB_PORT;
if (process.env.TEST_DB_USER) process.env.DB_USER = process.env.TEST_DB_USER;
if (process.env.TEST_DB_PASSWORD !== undefined) process.env.DB_PASSWORD = process.env.TEST_DB_PASSWORD;
process.env.DB_CONNECTION_LIMIT = '5';

// A deterministic server: a token minted in one test is valid in the next.
process.env.JWT_SECRET = 'jest-test-secret-0123456789abcdef0123456789abcdef';
// The suite logs in many times; the real limit is tested by hand, not here.
process.env.AUTH_RATE_MAX = '1000';
process.env.API_RATE_MAX = '5000';

// No cloud, no mail, no socket, no timer: these tests exercise HTTP and SQL.
process.env.CLOUDINARY_URL = '';
process.env.MAIL_MODE = 'off';
process.env.SMTP_HOST = '';
process.env.ENABLE_JOBS = 'false';
process.env.UPLOAD_DIR = require('node:path').join(require('node:os').tmpdir(), 'pole-position-test-uploads');
process.env.JOBS_TOKEN = 'jest-jobs-token';
process.env.PUBLIC_URL = 'http://localhost:4000';
process.env.CORS_ORIGINS = 'http://localhost:4200,http://127.0.0.1:4200';

// Dates in the seed are UTC; keep the server on the same clock.
process.env.TZ = 'UTC';
