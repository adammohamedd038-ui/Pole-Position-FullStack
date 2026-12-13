'use strict';

// Every catalogue read is "for a season". When the client does not name one the
// current season is used (seasons.is_current), which is what the Angular pages do.

async function currentSeason(db) {
  const rows = await db.query(
    `SELECT id, year, is_current AS isCurrent
       FROM seasons
      ORDER BY is_current DESC, year DESC
      LIMIT 1`,
  );
  return rows[0] || null;
}

// year may be undefined. An unknown year resolves to { id: null } so the list
// comes back empty instead of failing: a filter that matches nothing is not an
// error.
async function resolveSeason(db, year) {
  if (year === undefined || year === null) return currentSeason(db);
  const rows = await db.query('SELECT id, year, is_current AS isCurrent FROM seasons WHERE year = ? LIMIT 1', [year]);
  if (rows[0]) return rows[0];
  return { id: null, year, isCurrent: false };
}

module.exports = { currentSeason, resolveSeason };
