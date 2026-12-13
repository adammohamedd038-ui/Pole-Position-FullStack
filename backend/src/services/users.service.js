'use strict';

const { notFound, conflict } = require('../utils/errors');
const { buildMeta, offsetOf } = require('../utils/pagination');

const SORTABLE = {
  id: 'u.id',
  name: 'u.name',
  email: 'u.email',
  role: 'r.name',
  createdAt: 'u.created_at',
};

const DEFAULT_ORDER = 'u.created_at DESC, u.id DESC';

function mapUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    createdAt: row.createdAt,
  };
}

async function list(db, { page, limit, sort, q }) {
  const conditions = [];
  const params = [];
  if (q) {
    conditions.push('(u.name LIKE ? OR u.email LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const orderBy = sort ? `${sort.column} ${sort.direction}` : DEFAULT_ORDER;

  const countRows = await db.query(`SELECT COUNT(*) AS total FROM users u ${where}`, params);
  const rows = await db.query(
    `SELECT u.id, u.name, u.email, r.name AS role, u.created_at AS createdAt
       FROM users u
       JOIN roles r ON r.id = u.role_id
       ${where}
      ORDER BY ${orderBy}
      LIMIT ? OFFSET ?`,
    [...params, limit, offsetOf(page, limit)],
  );

  return { rows: rows.map(mapUser), meta: buildMeta(countRows[0] ? countRows[0].total : 0, page, limit) };
}

async function get(db, id) {
  const rows = await db.query(
    `SELECT u.id, u.name, u.email, r.name AS role, u.created_at AS createdAt
       FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ? LIMIT 1`,
    [id],
  );
  if (!rows[0]) throw notFound(`No user with id ${id}.`);
  return mapUser(rows[0]);
}

// The last administrator cannot be demoted: the project would lose the only
// account allowed to delete records and manage roles.
async function setRole(db, actorId, id, role) {
  const rows = await db.query(
    `SELECT u.id, r.name AS role FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ? LIMIT 1`,
    [id],
  );
  const existing = rows[0];
  if (!existing) throw notFound(`No user with id ${id}.`);

  if (existing.role === 'super_admin' && role !== 'super_admin') {
    const admins = await db.query(
      `SELECT COUNT(*) AS total FROM users u JOIN roles r ON r.id = u.role_id WHERE u.is_active=1 AND r.name = 'super_admin'`,
    );
    if (Number(admins[0].total) <= 1) {
      throw conflict('This is the last administrator: the role cannot be removed.');
    }
  }

  await db.withConnection(actorId, (tx) =>
    tx.execute('UPDATE users SET role_id = (SELECT id FROM roles WHERE name = ?) WHERE id = ?', [role, id]),
  );
  return get(db, id);
}

module.exports = { list, get, setRole, mapUser, SORTABLE, DEFAULT_ORDER };
