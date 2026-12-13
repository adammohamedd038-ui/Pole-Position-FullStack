'use strict';

// Rebuilds the test database from backend/sql/01..05 and gives the three seeded
// accounts a known password, so the suite can log in as each role.

require('./env');
const bcrypt = require('bcryptjs');
const mysql = require('mysql2/promise');
const { setupDatabase, friendlyError } = require('../../scripts/db-setup');

const ACCOUNTS = [
  { email: 'admin@pole.test', password: 'Admin123!' },
  { email: 'staff@pole.test', password: 'Staff123!' },
  { email: 'user@pole.test', password: 'User1234!' },
];

module.exports = async () => {
  let summary;
  try {
    summary = await setupDatabase({ database: process.env.DB_NAME, fresh: true, log: () => {} });
  } catch (error) {
    throw new Error(
      `The API suite needs a MySQL server. ${friendlyError(error)}\n` +
        'It reads DB_HOST / DB_PORT / DB_USER / DB_PASSWORD from backend/.env (XAMPP usually listens on port 3307), ' +
        'or TEST_DB_HOST / TEST_DB_PORT / TEST_DB_USER / TEST_DB_PASSWORD when you want a different server.',
    );
  }

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME,
  });
  try {
    for (const account of ACCOUNTS) {
      const digest = await bcrypt.hash(account.password, 4);
      await connection.query('UPDATE users SET password_hash = ?, is_active = 1 WHERE email = ?', [digest, account.email]);
    }
  } finally {
    await connection.end();
  }

  console.log(
    `[jest] rebuilt ${summary.database}: ${summary.tables} tables, ${summary.drivers} drivers, ` +
      `${summary.teams} teams, ${summary.races} races, ${summary.users} users`,
  );
};
