'use strict';

// Thin wrapper around mysql2/promise.
//
// Two things it gives the rest of the code:
//   1. Every SQL statement is a string plus a parameter array. Values are never
//      glued into the string, so the API cannot be used for SQL injection.
//   2. The connection pool is lazy: creating it does not open a socket, so the
//      process boots (and /api/health answers 503) even when MySQL is down.
//
// The triggers in 03_triggers.sql read the MySQL user variable
// @actor_user_id to fill activity_log.user_id. Writes therefore go through
// withConnection()/withTransaction() with the id of the logged-in user; the
// variable is set on that one connection before the statement runs.

const fs = require('node:fs');
const mysql = require('mysql2/promise');
const config = require('./config');

// DB_SSL turns TLS on; DB_SSL_CA adds the provider's certificate so the chain is
// verified, and DB_SSL_REJECT_UNAUTHORIZED=false accepts a provider that
// terminates TLS with its own certificate.
function sslOptions(dbConfig) {
  if (!dbConfig.ssl) return undefined;
  const options = { rejectUnauthorized: dbConfig.sslRejectUnauthorized !== false };
  if (dbConfig.sslCa) options.ca = fs.readFileSync(dbConfig.sslCa, 'utf8');
  return options;
}

function wrap(connection) {
  return {
    query: async (sql, params = []) => {
      const [rows] = await connection.execute(sql, params);
      return rows;
    },
    // execute() keeps the prepared-statement path for INSERT/UPDATE/DELETE.
    execute: async (sql, params = []) => {
      const [result] = await connection.execute(sql, params);
      return result;
    },
  };
}

function createDb(dbConfig = config.db) {
  const pool = mysql.createPool({
    host: dbConfig.host,
    port: dbConfig.port,
    user: dbConfig.user,
    password: dbConfig.password,
    database: dbConfig.database,
    waitForConnections: true,
    connectionLimit: dbConfig.connectionLimit,
    queueLimit: 0,
    charset: 'utf8mb4_unicode_ci',
    dateStrings: ['DATE', 'DATETIME'],
    decimalNumbers: true,
    timezone: 'Z',
    ssl: sslOptions(dbConfig),
  });

  pool.on('connection', connection => {
    connection.query("SET SESSION time_zone = '+00:00'", error => { if (error) connection.destroy(); });
  });

  async function withConnection(userId, fn) {
    const connection = await pool.getConnection();
    try {
      // Text protocol on purpose: SET does not accept a prepared statement here.
      await connection.query('SET @actor_user_id = ?', [userId == null ? null : Number(userId)]);
      return await fn(wrap(connection));
    } finally {
      try { await connection.query('SET @actor_user_id = NULL'); connection.release(); }
      catch (_) { connection.destroy(); }
    }
  }

  async function withTransaction(userId, fn) {
    const connection = await pool.getConnection();
    try {
      await connection.query('SET @actor_user_id = ?', [userId == null ? null : Number(userId)]);
      await connection.beginTransaction();
      const result = await fn(wrap(connection));
      await connection.commit();
      return result;
    } catch (error) {
      try { await connection.rollback(); } catch (_) { /* connection already gone */ }
      throw error;
    } finally {
      try { await connection.query('SET @actor_user_id = NULL'); connection.release(); }
      catch (_) { connection.destroy(); }
    }
  }

  return {
    // Reads that need no actor. Prepared statements also cover paginated reads.
    query: async (sql, params = []) => {
      const [rows] = await pool.execute(sql, params);
      return rows;
    },
    withConnection,
    withTransaction,

    // true / false, never throws: /api/health must answer 503 instead of crashing.
    async ping() {
      try {
        await pool.query('SELECT 1');
        return true;
      } catch (_) {
        return false;
      }
    },

    // The three SQL files are the schema version. There is no migrations table
    // (Task 1 owns the SQL), so the version is read from what is installed.
    async schemaVersion() {
      try {
        const rows = await pool.query(
          `SELECT
             MAX(TABLE_NAME = 'roles')     AS has_schema,
             MAX(TABLE_NAME = 'news')      AS has_seed,
             MAX(TABLE_NAME = 'activity_log') AS has_triggers
           FROM information_schema.TABLES
           WHERE TABLE_SCHEMA = DATABASE()`,
        );
        const row = rows[0] || {};
        if (row.has_triggers) return '003_triggers';
        if (row.has_seed) return '002_seed';
        if (row.has_schema) return '001_schema';
        return 'none';
      } catch (_) {
        return 'unknown';
      }
    },

    async close() {
      await pool.end();
    },
  };
}

module.exports = { createDb };
