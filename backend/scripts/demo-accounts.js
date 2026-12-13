'use strict';
// Gives the three seeded accounts a known password, so a fresh installation can
// log in as each role for the demo and for the API tests.
//
//   npm run demo:accounts
//
// Safe to run again: it only rewrites those three accounts. Change the passwords
// below before putting a real project online.
const bcrypt = require('bcryptjs');
const { createDb } = require('../src/db');

const ACCOUNTS = [
  { role: 'super_admin', name: 'Demo Admin', email: 'admin@pole.test', password: 'Admin123!' },
  { role: 'staff', name: 'Demo Staff', email: 'staff@pole.test', password: 'Staff123!' },
  { role: 'user', name: 'Demo User', email: 'user@pole.test', password: 'User1234!' },
];

const db = createDb();

(async () => {
  for (const account of ACCOUNTS) {
    const digest = await bcrypt.hash(account.password, 12);
    const updated = await db.withConnection(null, tx =>
      tx.execute('UPDATE users SET password_hash = ?, is_active = 1 WHERE email = ?', [digest, account.email]),
    );
    if (!updated.affectedRows) {
      await db.withConnection(null, tx =>
        tx.execute(
          `INSERT INTO users (role_id, name, email, password_hash)
           VALUES ((SELECT id FROM roles WHERE name = ?), ?, ?, ?)`,
          [account.role, account.name, account.email, digest],
        ),
      );
    }
    console.log(`${account.role.padEnd(11)} ${account.email.padEnd(18)} ${account.password}`);
  }
  console.log('Done. Change these passwords before putting the project online.');
})()
  .catch(error => {
    console.error(error.code === 'ER_NO_SUCH_TABLE' ? 'Import backend/sql/01..05 first (or run npm run db:setup).' : error.message);
    process.exitCode = 1;
  })
  .finally(() => db.close());
