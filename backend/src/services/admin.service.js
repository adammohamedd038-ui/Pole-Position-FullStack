'use strict';

async function stats(db) {
  const counts = await db.query(
    `SELECT (SELECT COUNT(*) FROM drivers)  AS drivers,
            (SELECT COUNT(*) FROM teams)    AS teams,
            (SELECT COUNT(*) FROM races)    AS races,
            (SELECT COUNT(*) FROM circuits) AS circuits,
            (SELECT COUNT(*) FROM races WHERE race_date < CURDATE())  AS completed,
            (SELECT COUNT(*) FROM races WHERE race_date >= CURDATE()) AS upcoming`,
  );
  const row = counts[0] || {};
  return {
    counts: {
      drivers: Number(row.drivers ?? 0),
      teams: Number(row.teams ?? 0),
      races: Number(row.races ?? 0),
      circuits: Number(row.circuits ?? 0),
    },
    races: {
      completed: Number(row.completed ?? 0),
      upcoming: Number(row.upcoming ?? 0),
    },
  };
}

// activity_log rows are written by the triggers in 03_triggers.sql, so a change
// made directly in MySQL appears here too.
async function activities(db, limit) {
  const rows = await db.query(
    `SELECT a.id, a.action, a.entity_type AS entityType, a.entity_id AS entityId,
            a.description, a.created_at AS createdAt, u.name AS user
       FROM activity_log a
       LEFT JOIN users u ON u.id = a.user_id
      ORDER BY a.created_at DESC, a.id DESC
      LIMIT ?`,
    [limit],
  );
  return rows.map((row) => ({
    id: row.id,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    description: row.description,
    user: row.user ?? null,
    createdAt: row.createdAt,
  }));
}

module.exports = { stats, activities };
