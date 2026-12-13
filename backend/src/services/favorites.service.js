'use strict';

const { notFound, unprocessable } = require('../utils/errors');

const SELECT_FAVORITE = `
  SELECT f.id,
         f.driver_id AS driverId,
         f.team_id   AS teamId,
         f.created_at AS createdAt,
         d.full_name AS driverName,
         t.name      AS teamName
    FROM favorites f
    LEFT JOIN drivers d ON d.id = f.driver_id
    LEFT JOIN teams   t ON t.id = f.team_id
   WHERE f.user_id = ?`;

function mapFavorite(row) {
  const isDriver = row.driverId !== null && row.driverId !== undefined;
  return {
    type: isDriver ? 'driver' : 'team',
    id: isDriver ? row.driverId : row.teamId,
    name: isDriver ? row.driverName : row.teamName,
    createdAt: row.createdAt,
  };
}

async function list(db, userId) {
  const rows = await db.query(`${SELECT_FAVORITE} ORDER BY f.created_at DESC, f.id DESC`, [userId]);
  return rows.map(mapFavorite);
}

async function add(db, userId, { driverId, teamId }) {
  const isDriver = driverId !== undefined && driverId !== null;
  const table = isDriver ? 'drivers' : 'teams';
  const id = isDriver ? driverId : teamId;

  const exists = await db.query(`SELECT id FROM ${table} WHERE id = ? LIMIT 1`, [id]);
  if (!exists[0]) {
    throw unprocessable(`There is no ${isDriver ? 'driver' : 'team'} with id ${id}.`, [
      { field: isDriver ? 'driverId' : 'teamId', message: `no ${isDriver ? 'driver' : 'team'} with id ${id}` },
    ]);
  }

  const column = isDriver ? 'driver_id' : 'team_id';
  await db.withConnection(userId, (tx) =>
    tx.execute(`INSERT IGNORE INTO favorites (user_id, ${column}) VALUES (?, ?)`, [userId, id]),
  );

  const rows = await db.query(`${SELECT_FAVORITE} AND f.${column} = ? LIMIT 1`, [userId, id]);
  return mapFavorite(rows[0]);
}

async function remove(db, userId, type, id) {
  const column = type === 'driver' ? 'driver_id' : 'team_id';
  const result = await db.withConnection(userId, (tx) =>
    tx.execute(`DELETE FROM favorites WHERE user_id = ? AND ${column} = ?`, [userId, id]),
  );
  if (!result.affectedRows) throw notFound(`This ${type} is not in your favourites.`);
}

module.exports = { list, add, remove };
