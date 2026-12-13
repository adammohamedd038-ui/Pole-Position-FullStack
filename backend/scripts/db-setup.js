'use strict';

// Builds a database from the four SQL files, in order:
//
//   sql/01_schema.sql          tables, keys, indexes, views
//   sql/02_seed.sql            the 2026 season, 22 drivers, demo accounts
//   sql/03_triggers.sql        activity_log triggers
//   sql/04_app_features.sql    notifications, sessions and the rest of the app tables
//   sql/05_task4_upgrade.sql   circuits.image_url, races.image_url, race_reminder_log
//                              (every step checks first, so it is safe to run twice)
//
// Three callers use this module, so they all build the database the same way:
//   npm run db:setup              a local or managed database, DB_* from .env
//   npm run db:test               the Jest database, dropped and rebuilt
//   __tests__/setup/global-setup.js   the same, before the suite runs
//
// The SQL files name the database themselves (CREATE DATABASE pole_position /
// USE pole_position). Those two directives are removed here and the connection
// carries the database instead, so the same files can build any database name
// without editing them.

const fs = require('fs');
const path = require('path');
// This script is also started by Jest, before any src/ module runs, so it reads
// backend/.env itself. Without this the script silently fell back to
// root@127.0.0.1:3306 and ignored DB_PORT, which is 3307 on a typical XAMPP box.
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mysql = require('mysql2/promise');

const SQL_DIR = path.join(__dirname, '..', 'sql');
const FILES = [
  '01_schema.sql',
  '02_seed.sql',
  '03_triggers.sql',
  '04_app_features.sql',
  '05_task4_upgrade.sql',
];

const TEST_DB_FALLBACK = 'pole_position_test';

function truthy(value) {
  return ['1', 'true', 'yes', 'on'].includes(String(value || '').toLowerCase());
}

// Connection settings for the setup script only. The API has its own copy in
// src/config.js; this one also has to connect without a database selected.
function connectionOptions(overrides = {}) {
  const useSsl = truthy(process.env.DB_SSL);
  const options = {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    connectTimeout: Number(process.env.DB_CONNECT_TIMEOUT_MS || 15000),
    multipleStatements: true,
    charset: 'utf8mb4_unicode_ci',
    ...overrides,
  };
  if (useSsl) {
    const caPath = process.env.DB_SSL_CA || '';
    options.ssl = {
      // Aiven hands out a CA certificate; when it is provided the chain is
      // verified properly. Managed providers that terminate TLS themselves
      // work with DB_SSL_REJECT_UNAUTHORIZED=false.
      rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED ? truthy(process.env.DB_SSL_REJECT_UNAUTHORIZED) : Boolean(caPath),
      ...(caPath ? { ca: fs.readFileSync(caPath, 'utf8') } : {}),
    };
  }
  return options;
}

// The database name reaches SQL text (CREATE/DROP DATABASE cannot take a
// placeholder), so it is checked instead of escaped.
function safeDatabaseName(name) {
  if (!/^[A-Za-z0-9_]{1,64}$/.test(String(name || ''))) {
    throw new Error(`Unsafe database name: ${JSON.stringify(name)}. Use letters, digits and underscores only.`);
  }
  return name;
}

function stripDatabaseDirectives(sql) {
  return sql
    .replace(/CREATE\s+DATABASE[\s\S]*?;/i, '')
    .replace(/^\s*USE\s+`?[A-Za-z0-9_]+`?\s*;\s*$/gim, '')
    // DELIMITER is a mysql-client instruction. The driver sends the routine body
    // as one statement, so the custom terminator becomes a normal semicolon.
    .replace(/^\s*DELIMITER\s+\S+\s*$/gim, '')
    .replace(/\$\$\s*$/gm, ';');
}

async function counts(connection) {
  const [rows] = await connection.query(
    `SELECT
       (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE') AS tables,
       (SELECT COUNT(*) FROM drivers)  AS drivers,
       (SELECT COUNT(*) FROM teams)    AS teams,
       (SELECT COUNT(*) FROM races)    AS races,
       (SELECT COUNT(*) FROM users)    AS users`,
  );
  const row = rows[0] || {};
  return { tables: Number(row.tables || 0), drivers: Number(row.drivers || 0), teams: Number(row.teams || 0), races: Number(row.races || 0), users: Number(row.users || 0) };
}

/**
 * Creates (and optionally drops first) a database and applies the four SQL files.
 *
 * @param {object}  options
 * @param {string}  [options.database]  database name, defaults to DB_NAME or pole_position
 * @param {boolean} [options.fresh]     drop the database before building it
 * @param {function}[options.log]       progress sink, defaults to console.log
 */
async function setupDatabase({ database, fresh = false, log = console.log } = {}) {
  const name = safeDatabaseName(database || process.env.DB_NAME || 'pole_position');
  const options = connectionOptions();

  const server = await mysql.createConnection(options);
  try {
    if (fresh) {
      log(`  dropping database ${name}`);
      await server.query(`DROP DATABASE IF EXISTS \`${name}\``);
    }
    await server.query(`CREATE DATABASE IF NOT EXISTS \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  } finally {
    await server.end();
  }

  const connection = await mysql.createConnection(connectionOptions({ database: name }));
  try {
    for (const file of FILES) {
      const sql = stripDatabaseDirectives(fs.readFileSync(path.join(SQL_DIR, file), 'utf8'));
      const startedAt = Date.now();
      await connection.query(sql);
      log(`  applied sql/${file} (${Date.now() - startedAt} ms)`);
    }
    const summary = await counts(connection);
    return { database: name, files: FILES, ...summary };
  } finally {
    await connection.end();
  }
}

function describeTarget() {
  const host = process.env.DB_HOST || '127.0.0.1';
  const port = process.env.DB_PORT || 3306;
  return `${process.env.DB_USER || 'root'}@${host}:${port}`;
}

function friendlyError(error) {
  const code = error && error.code;
  if (code === 'ECONNREFUSED') {
    return `MySQL refused the connection to ${describeTarget()}. Is the server running? (XAMPP, "net start MySQL80", or a managed database URL)`;
  }
  if (code === 'ER_ACCESS_DENIED_ERROR') {
    return `MySQL rejected the credentials for ${describeTarget()}. Check DB_USER and DB_PASSWORD in backend/.env.`;
  }
  if (code === 'ENOTFOUND' || code === 'ETIMEDOUT') {
    return `MySQL host ${process.env.DB_HOST} could not be reached. Check DB_HOST and the provider's "allow this IP" setting.`;
  }
  return error && error.message ? error.message : String(error);
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const fresh = args.includes('--fresh');
  const forTests = args.includes('--test');

  // --test: build the database the Jest suite uses, on the server named by
  // TEST_DB_* when those are set (a CI service container, for example).
  if (forTests) {
    process.env.DB_NAME = process.env.TEST_DB_NAME || TEST_DB_FALLBACK;
    for (const key of ['HOST', 'PORT', 'USER', 'PASSWORD']) {
      if (process.env[`TEST_DB_${key}`] !== undefined) process.env[`DB_${key}`] = process.env[`TEST_DB_${key}`];
    }
  }

  const target = process.env.DB_NAME || 'pole_position';
  console.log(`Building ${target} on ${describeTarget()}${fresh ? ' (fresh)' : ''}`);

  setupDatabase({ database: target, fresh })
    .then((summary) => {
      console.log(`Done: ${summary.database} has ${summary.tables} tables, ${summary.drivers} drivers, ${summary.teams} teams, ${summary.races} races, ${summary.users} users.`);
    })
    .catch((error) => {
      console.error(`Failed: ${friendlyError(error)}`);
      process.exit(1);
    });
}

module.exports = { setupDatabase, connectionOptions, stripDatabaseDirectives, safeDatabaseName, friendlyError, FILES, TEST_DB_FALLBACK };
