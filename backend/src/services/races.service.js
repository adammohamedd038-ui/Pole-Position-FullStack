'use strict';

const { notFound, conflict, unprocessable } = require('../utils/errors');
const { buildMeta, offsetOf } = require('../utils/pagination');
const { resolveSeason } = require('./season.service');

const SORTABLE = {
  id: 'v.id',
  round: 'v.round',
  name: 'v.name',
  date: 'v.race_date',
  season: 's.year',
  status: 'v.status',
};

const DEFAULT_ORDER = 's.year DESC, v.round ASC';

// v_races (Task 1) already carries the circuit columns and the Completed /
// Upcoming status; circuits is joined for the full nested object.
const SELECT_RACE = `
  SELECT v.id, s.year AS season, v.round, v.name, v.race_date AS date,
         v.start_time AS startTime, v.is_sprint AS isSprint, v.status, v.location,
         r.image_url AS imageUrl,
         c.id AS circuitId, c.name AS circuitName, c.city, c.country AS circuitCountry,
         c.circuit_type AS circuitType, c.length_km AS lengthKm, c.laps
    FROM v_races v
    JOIN seasons  s ON s.id = v.season_id
    JOIN circuits c ON c.id = v.circuit_id
    JOIN races    r ON r.id = v.id`;

function mapRace(row) {
  if (!row) return null;
  return {
    id: row.id,
    season: row.season,
    round: row.round,
    name: row.name,
    date: row.date,
    startTime: row.startTime ?? null,
    circuit: row.circuitId
      ? {
          id: row.circuitId,
          name: row.circuitName,
          city: row.city,
          country: row.circuitCountry,
          location: row.location,
          type: row.circuitType,
          lengthKm: row.lengthKm === null || row.lengthKm === undefined ? null : Number(row.lengthKm),
          laps: row.laps === null || row.laps === undefined ? null : Number(row.laps),
        }
      : null,
    location: row.location,
    imageUrl: row.imageUrl ?? null,
    isSprint: Boolean(row.isSprint),
    status: row.status,
  };
}

function filters({ q, status, location, circuit, seasonId }) {
  const conditions = [];
  const params = [];
  if (q) {
    conditions.push('(v.name LIKE ? OR v.location LIKE ? OR v.circuit_id IN (SELECT id FROM circuits WHERE name LIKE ?))');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (status) {
    // COLLATE: v.status comes from a CASE expression, so it is coercible and would
    // otherwise clash with the utf8mb4_unicode_ci parameter collation.
    conditions.push('v.status COLLATE utf8mb4_unicode_ci = ?');
    params.push(status);
  }
  if (location) {
    conditions.push('v.location = ?');
    params.push(location);
  }
  if (circuit) {
    conditions.push('v.circuit_id IN (SELECT id FROM circuits WHERE name=?)');
    params.push(circuit);
  }
  if (seasonId) {
    conditions.push('v.season_id = ?');
    params.push(seasonId);
  }
  return { sql: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '', params };
}

async function list(db, { page, limit, sort, q, status, location, circuit, season }) {
  const seasonRef = await resolveSeason(db, season);
  if (!seasonRef?.id) return {rows:[],meta:buildMeta(0,page,limit)};
  const where = filters({ q, status, location, circuit, seasonId: seasonRef.id });
  const orderBy = sort ? `${sort.column} ${sort.direction}` : DEFAULT_ORDER;

  const countRows = await db.query(
    `SELECT COUNT(*) AS total FROM v_races v JOIN seasons s ON s.id = v.season_id ${where.sql}`,
    where.params,
  );
  const rows = await db.query(
    `${SELECT_RACE} ${where.sql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
    [...where.params, limit, offsetOf(page, limit)],
  );

  const locations = await db.query('SELECT DISTINCT location FROM circuits ORDER BY location');
  const seasons = await db.query('SELECT year FROM seasons ORDER BY year DESC');

  return {
    rows: rows.map(mapRace),
    meta: buildMeta(countRows[0] ? countRows[0].total : 0, page, limit, {
      location: locations.map((row) => row.location),
      season: seasons.map((row) => String(row.year)),
    }),
  };
}

async function find(db, id) {
  const rows = await db.query(`${SELECT_RACE} WHERE v.id = ? LIMIT 1`, [id]);
  return mapRace(rows[0]);
}

async function get(db, id) {
  const race = await find(db, id);
  if (!race) throw notFound(`No race with id ${id}.`);
  return race;
}

async function create(db, actorId, body) {
  const result = await db.withConnection(actorId, (tx) =>
    tx.execute(
      `INSERT INTO races (season_id, circuit_id, round, name, race_date, start_time, is_sprint)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [body.seasonId, body.circuitId, body.round, body.name, body.date, body.startTime ?? null, body.isSprint ? 1 : 0],
    ),
  );
  return find(db, result.insertId);
}

async function update(db, actorId, id, body) {
  const existing = await db.query('SELECT id FROM races WHERE id = ? LIMIT 1', [id]);
  if (!existing[0]) throw notFound(`No race with id ${id}.`);

  const sets = [];
  const params = [];
  if (body.seasonId !== undefined) { sets.push('season_id = ?'); params.push(body.seasonId); }
  if (body.circuitId !== undefined) { sets.push('circuit_id = ?'); params.push(body.circuitId); }
  if (body.round !== undefined) { sets.push('round = ?'); params.push(body.round); }
  if (body.name !== undefined) { sets.push('name = ?'); params.push(body.name); }
  if (body.date !== undefined) { sets.push('race_date = ?'); params.push(body.date); }
  if (body.startTime !== undefined) { sets.push('start_time = ?'); params.push(body.startTime); }
  if (body.isSprint !== undefined) { sets.push('is_sprint = ?'); params.push(body.isSprint ? 1 : 0); }
  if (sets.length) {
    await db.withConnection(actorId, (tx) => tx.execute(`UPDATE races SET ${sets.join(', ')} WHERE id = ?`, [...params, id]));
  }
  return find(db, id);
}

// Used by POST /races/:id/image: the file is already stored, only the URL is saved.
async function setImage(db, actorId, id, imageUrl) {
  const existing = await db.query('SELECT id FROM races WHERE id = ? LIMIT 1', [id]);
  if (!existing[0]) throw notFound(`No race with id ${id}.`);
  await db.withConnection(actorId, (tx) => tx.execute('UPDATE races SET image_url = ? WHERE id = ?', [imageUrl, id]));
  return get(db, id);
}

async function remove(db, actorId, id) {
  const existing = await db.query('SELECT id FROM races WHERE id = ? LIMIT 1', [id]);
  if (!existing[0]) throw notFound(`No race with id ${id}.`);

  const refs = await db.query(
    `SELECT (SELECT COUNT(*) FROM race_results WHERE race_id = ?) AS results,
            (SELECT COUNT(*) FROM comments     WHERE race_id = ?) AS comments`,
    [id, id],
  );
  const counts = refs[0] || {};
  const used = Object.entries(counts).filter(([, value]) => Number(value) > 0);
  if (used.length) {
    throw conflict(
      `Race ${id} is still referenced (${used.map(([name, value]) => `${name}: ${value}`).join(', ')}).`,
      used.map(([name, value]) => ({ field: name, message: `${value} row(s) still reference this race` })),
    );
  }

  await db.withConnection(actorId, (tx) => tx.execute('DELETE FROM races WHERE id = ?', [id]));
}

// ---------------------------------------------------------------------
//  Classification (race_results) - the many-to-many between drivers and races
// ---------------------------------------------------------------------

const SELECT_RESULTS = `
  SELECT rr.id,
         rr.finish_position AS position,
         rr.driver_id       AS driverId,
         d.full_name        AS driverName,
         rr.team_id         AS teamId,
         t.name             AS teamName,
         rr.grid_position   AS grid,
         rr.points,
         rr.status,
         rr.fastest_lap     AS fastestLap
    FROM race_results rr
    JOIN drivers d ON d.id = rr.driver_id
    JOIN teams   t ON t.id = rr.team_id
   WHERE rr.race_id = ?`;

function mapResult(row) {
  return {
    id: row.id,
    position: row.position === null || row.position === undefined ? null : Number(row.position),
    driverId: row.driverId,
    driverName: row.driverName,
    teamId: row.teamId,
    teamName: row.teamName,
    grid: row.grid === null || row.grid === undefined ? null : Number(row.grid),
    points: Number(row.points ?? 0),
    status: row.status,
    fastestLap: Boolean(row.fastestLap),
  };
}

async function listResults(db, raceId) {
  const race = await find(db, raceId);
  if (!race) throw notFound(`No race with id ${raceId}.`);
  const rows = await db.query(
    `${SELECT_RESULTS} ORDER BY rr.finish_position IS NULL, rr.finish_position ASC, rr.grid_position ASC, rr.id ASC`,
    [raceId],
  );
  return rows.map(mapResult);
}

// Official points system: 25-18-15-12-10-8-6-4-2-1 for a Grand Prix (plus one
// point for the fastest lap when the driver is classified in the top ten) and
// 8-7-6-5-4-3-2-1 for a sprint.
const GP_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
const SPRINT_POINTS = [8, 7, 6, 5, 4, 3, 2, 1];

function expectedPoints(position, fastestLap, isSprint) {
  if (!position) return 0;
  const table = isSprint ? SPRINT_POINTS : GP_POINTS;
  const base = table[position - 1] ?? 0;
  const bonus = !isSprint && fastestLap && position <= 10 ? 1 : 0;
  return base + bonus;
}

async function replaceResults(db, actorId, raceId, rows, {requireFastestLap=true, awardLegacyFastestLap=true}={}) {
  const raceRows = await db.query(
    `SELECT r.id, r.is_sprint AS isSprint FROM races r WHERE r.id = ? LIMIT 1`,
    [raceId],
  );
  const race = raceRows[0];
  if (!race) throw notFound(`No race with id ${raceId}.`);

  const details = [];

  const normalized = rows.map((row, index) => {
    const status = row.status || 'finished';
    const position = status === 'dnf' || status === 'dns' || status === 'dsq' ? null : row.position ?? null;
    const fastestLap = Boolean(row.fastestLap);
    const expected = expectedPoints(position, awardLegacyFastestLap && fastestLap, Boolean(race.isSprint));
    const points = row.points === undefined ? expected : Number(row.points);
    if (points !== expected) {
      details.push({
        field: `results.${index}.points`,
        message: `position ${position ?? 'none'} in a ${race.isSprint ? 'sprint' : 'Grand Prix'} is worth ${expected} point(s), not ${points}`,
      });
    }
    return {
      raceId,
      driverId: row.driverId,
      teamId: row.teamId,
      grid: row.grid ?? null,
      position,
      points,
      status,
      fastestLap,
    };
  });

  const fastest = rows.filter((row) => row.fastestLap);
  if (requireFastestLap && rows.length > 0 && fastest.length !== 1) {
    details.push({ field: 'fastestLap', message: 'exactly one driver must hold the fastest lap' });
  }

  if (details.length) throw unprocessable('The classification does not match the official points system.', details);

  const driverIds = [...new Set(normalized.map((row) => row.driverId))];
  const teamIds = [...new Set(normalized.map((row) => row.teamId))];
  if (driverIds.length) {
    const drivers = await db.query(
      `SELECT id FROM drivers WHERE id IN (${driverIds.map(() => '?').join(', ')})`,
      driverIds,
    );
    const known = new Set(drivers.map((row) => row.id));
    driverIds.filter((id) => !known.has(id)).forEach((id) => {
      details.push({ field: 'driverId', message: `no driver with id ${id}` });
    });
  }
  if (teamIds.length) {
    const teams = await db.query(`SELECT id FROM teams WHERE id IN (${teamIds.map(() => '?').join(', ')})`, teamIds);
    const known = new Set(teams.map((row) => row.id));
    teamIds.filter((id) => !known.has(id)).forEach((id) => {
      details.push({ field: 'teamId', message: `no team with id ${id}` });
    });
  }
  if (details.length) throw unprocessable('The classification refers to rows that do not exist.', details);

  await db.withTransaction(actorId, async (tx) => {
    const [locked] = await tx.query('SELECT id,season_id AS seasonId,is_sprint AS isSprint FROM races WHERE id=? FOR UPDATE',[raceId]);
    if (!locked || Boolean(locked.isSprint)!==Boolean(race.isSprint)) throw conflict('Race changed while the results were being saved. Reload and try again.');
    const previous = await tx.query('SELECT driver_id AS driverId,team_id AS teamId,points,finish_position AS position FROM race_results WHERE race_id=?',[raceId]);
    const change = (map,id,entry,sign) => {
      const sum=map.get(id) || {points:0,wins:0,podiums:0,teamId:entry.teamId};
      sum.points+=sign*Number(entry.points);
      sum.wins+=sign*Number(entry.position===1);
      sum.podiums+=sign*Number(entry.position!==null && entry.position<=3);
      if(sign>0) sum.teamId=entry.teamId;
      map.set(id,sum);
    };
    const driverDelta=new Map(), teamDelta=new Map();
    for(const [set,sign] of [[previous,-1],[normalized,1]]) for(const e of set) {
      change(driverDelta,e.driverId,e,sign); change(teamDelta,e.teamId,e,sign);
    }
    for(const [key,map] of [['driver',driverDelta],['team',teamDelta]]) for(const [id,d] of [...map].sort((a,b)=>a[0]-b[0])) {
      const table=`${key}_standings`, column=`${key}_id`;
      if(key==='driver') await tx.execute(`INSERT INTO driver_standings (season_id,driver_id,team_id) VALUES (?,?,?) ON DUPLICATE KEY UPDATE team_id=VALUES(team_id)`,[locked.seasonId,id,d.teamId]);
      else await tx.execute(`INSERT INTO team_standings (season_id,team_id) VALUES (?,?) ON DUPLICATE KEY UPDATE team_id=VALUES(team_id)`,[locked.seasonId,id]);
      await tx.execute(`UPDATE ${table} SET points=GREATEST(0,points+?),wins=GREATEST(0,CAST(wins AS SIGNED)+?),podiums=GREATEST(0,CAST(podiums AS SIGNED)+?) WHERE season_id=? AND ${column}=?`,[d.points,d.wins,d.podiums,locked.seasonId,id]);
    }
    await tx.execute(`INSERT INTO activity_log (user_id,action,entity_type,entity_id,description)
      VALUES (?,'updated','race',?,'Published race results')`,[actorId,raceId]);
    await tx.execute('DELETE FROM race_results WHERE race_id = ?', [raceId]);
    for (const row of normalized) {
      await tx.execute(
        `INSERT INTO race_results (race_id, driver_id, team_id, grid_position, finish_position, points, status, fastest_lap)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [row.raceId, row.driverId, row.teamId, row.grid, row.position, row.points, row.status, row.fastestLap ? 1 : 0],
      );
    }
  });

  return listResults(db, raceId);
}

module.exports = {
  list,
  get,
  find,
  create,
  update,
  setImage,
  remove,
  listResults,
  replaceResults,
  expectedPoints,
  SORTABLE,
  DEFAULT_ORDER,
};
