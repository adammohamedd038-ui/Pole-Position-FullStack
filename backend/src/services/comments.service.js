'use strict';

const { notFound, forbidden, unprocessable } = require('../utils/errors');
const { buildMeta, offsetOf } = require('../utils/pagination');

// comments has one nullable foreign key per content page and a CHECK that
// exactly one of them is set. This map is the only place the API translates
// between the public entityType and the column.
const ENTITY = {
  driver: { column: 'driver_id', table: 'drivers' },
  team: { column: 'team_id', table: 'teams' },
  race: { column: 'race_id', table: 'races' },
  circuit: { column: 'circuit_id', table: 'circuits' },
  news: { column: 'news_id', table: 'news' },
};

const SELECT_COMMENT = `
  SELECT c.id, c.body, c.created_at AS createdAt,
         c.driver_id, c.team_id, c.race_id, c.circuit_id, c.news_id,
         u.id AS authorId, u.name AS authorName
    FROM comments c
    JOIN users u ON u.id = c.user_id`;

function entityOf(row) {
  for (const [type, { column }] of Object.entries(ENTITY)) {
    if (row[column] !== null && row[column] !== undefined) return { entityType: type, entityId: row[column] };
  }
  return { entityType: null, entityId: null };
}

function mapComment(row) {
  const entity = entityOf(row);
  return {
    id: row.id,
    body: row.body,
    author: { id: row.authorId, name: row.authorName },
    entityType: entity.entityType,
    entityId: entity.entityId,
    createdAt: row.createdAt,
  };
}

async function list(db, { entityType, entityId, page, limit }) {
  const { column } = ENTITY[entityType];
  const countRows = await db.query(`SELECT COUNT(*) AS total FROM comments WHERE ${column} = ?`, [entityId]);
  const rows = await db.query(
    `${SELECT_COMMENT} WHERE c.${column} = ? ORDER BY c.created_at ASC, c.id ASC LIMIT ? OFFSET ?`,
    [entityId, limit, offsetOf(page, limit)],
  );
  return { rows: rows.map(mapComment), meta: buildMeta(countRows[0] ? countRows[0].total : 0, page, limit) };
}

async function assertEntityExists(db, entityType, entityId) {
  const { table } = ENTITY[entityType];
  const rows = await db.query(`SELECT id FROM ${table} WHERE id = ? LIMIT 1`, [entityId]);
  if (!rows[0]) {
    throw unprocessable(`There is no ${entityType} with id ${entityId}.`, [
      { field: 'entityId', message: `no ${entityType} with id ${entityId}` },
    ]);
  }
}

async function create(db, userId, { body, entityType, entityId }) {
  await assertEntityExists(db, entityType, entityId);
  const { column } = ENTITY[entityType];
  const result = await db.withConnection(userId, (tx) =>
    tx.execute(`INSERT INTO comments (user_id, body, ${column}) VALUES (?, ?, ?)`, [userId, body, entityId]),
  );
  const rows = await db.query(`${SELECT_COMMENT} WHERE c.id = ? LIMIT 1`, [result.insertId]);
  return mapComment(rows[0]);
}

async function remove(db, userId, id, user) {
  const rows = await db.query('SELECT id, user_id AS userId FROM comments WHERE id = ? LIMIT 1', [id]);
  const existing = rows[0];
  if (!existing) throw notFound(`No comment with id ${id}.`);
  const isAdmin = user && user.role === 'super_admin';
  if (!isAdmin && existing.userId !== userId) {
    throw forbidden('Only the author or an administrator can delete this comment.');
  }
  await db.withConnection(userId, (tx) => tx.execute('DELETE FROM comments WHERE id = ?', [id]));
}

module.exports = { list, create, remove, ENTITY };
