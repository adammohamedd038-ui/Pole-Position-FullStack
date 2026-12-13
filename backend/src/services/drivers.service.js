'use strict';

const { notFound, conflict, unprocessable } = require('../utils/errors');
const { buildMeta, offsetOf } = require('../utils/pagination');
const { resolveSeason } = require('./season.service');

// Sort keys the client may use -> the SQL expression they map to. A whitelist
// means a query parameter never reaches the SQL text.
const SORTABLE = {
  id: 'd.id',
  name: 'd.full_name',
  number: 'd.driver_number',
  country: 'd.country',
  points: 'points',
  position: 'position',
  createdAt: 'd.created_at',
};

// rk.position, not the select alias: MySQL does not resolve an alias inside an
// ORDER BY expression, only a bare alias reference.
const DEFAULT_ORDER = 'rk.position IS NULL, rk.position ASC, d.full_name ASC';

// One driver row, with the team of the season and the championship position
// derived by RANK() over the whole season (not over the filtered page).
const SELECT_DRIVER = `
  SELECT d.id,
         d.full_name      AS name,
         d.driver_number  AS number,
         d.country,
         d.date_of_birth  AS dateOfBirth,
         d.photo_url      AS photoUrl,
         d.is_active      AS isActive,
         d.created_at     AS createdAt,
         d.updated_at     AS updatedAt,
         t.id             AS teamId,
         t.name           AS teamName,
         COALESCE(ds.points, 0) AS points,
         rk.position      AS position
    FROM drivers d
    LEFT JOIN driver_season_team dst ON dst.driver_id = d.id AND dst.season_id = ?
    LEFT JOIN teams t ON t.id = dst.team_id
    LEFT JOIN driver_standings ds ON ds.driver_id = d.id AND ds.season_id = ?
    LEFT JOIN (
      SELECT driver_id, season_id, points,
             RANK() OVER (PARTITION BY season_id ORDER BY points DESC, wins DESC) AS position
        FROM driver_standings
    ) rk ON rk.driver_id = d.id AND rk.season_id = ?`;

function mapDriver(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    number: row.number,
    country: row.country,
    team: row.teamId ? { id: row.teamId, name: row.teamName } : null,
    photoUrl: row.photoUrl ?? null,
    points: Number(row.points ?? 0),
    position: row.position === null || row.position === undefined ? null : Number(row.position),
    dateOfBirth: row.dateOfBirth ?? null,
    isActive: Boolean(row.isActive),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function filters({ q, team, country }) {
  const conditions = [];
  const params = [];
  if (q) {
    conditions.push('d.full_name LIKE ?');
    params.push(`%${q}%`);
  }
  if (team) {
    conditions.push('t.name = ?');
    params.push(team);
  }
  if (country) {
    conditions.push('d.country = ?');
    params.push(country);
  }
  return { sql: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '', params };
}

async function filterOptions(db, seasonId) {
  const teams = await db.query(
    `SELECT DISTINCT t.name
       FROM teams t
       JOIN driver_season_team dst ON dst.team_id = t.id AND dst.season_id = ?
      ORDER BY t.name`,
    [seasonId],
  );
  const countries = await db.query('SELECT DISTINCT d.country FROM drivers d ORDER BY d.country');
  return {
    team: teams.map((row) => row.name),
    country: countries.map((row) => row.country),
  };
}

async function list(db, { page, limit, sort, q, team, country, season }) {
  const seasonRef = await resolveSeason(db, season);
  const where = filters({ q, team, country });
  const orderBy = sort ? `${sort.column} ${sort.direction}` : DEFAULT_ORDER;
  const seasonParams = [seasonRef.id, seasonRef.id, seasonRef.id];

  const countRows = await db.query(
    `SELECT COUNT(*) AS total
       FROM drivers d
       LEFT JOIN driver_season_team dst ON dst.driver_id = d.id AND dst.season_id = ?
       LEFT JOIN teams t ON t.id = dst.team_id
       ${where.sql}`,
    [seasonRef.id, ...where.params],
  );

  const rows = await db.query(
    `${SELECT_DRIVER} ${where.sql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
    [...seasonParams, ...where.params, limit, offsetOf(page, limit)],
  );

  return {
    rows: rows.map(mapDriver),
    meta: buildMeta(countRows[0] ? countRows[0].total : 0, page, limit, await filterOptions(db, seasonRef.id)),
  };
}

async function find(db, id, season) {
  const seasonRef = await resolveSeason(db, season);
  const rows = await db.query(`${SELECT_DRIVER} WHERE d.id = ? LIMIT 1`, [seasonRef.id, seasonRef.id, seasonRef.id, id]);
  return mapDriver(rows[0]);
}

async function get(db, id, season) {
  const driver = await find(db, id, season);
  if (!driver) throw notFound(`No driver with id ${id}.`);
  return driver;
}

function splitName(body, existing) {
  if (body.name) {
    const parts = body.name.trim().split(/\s+/);
    if (parts.length < 2) return null;
    return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
  }
  const firstName = body.firstName !== undefined ? body.firstName : existing && existing.firstName;
  const lastName = body.lastName !== undefined ? body.lastName : existing && existing.lastName;
  if (!firstName || !lastName) return null;
  return { firstName, lastName };
}

async function create(db, actorId, body) {
  const seasonRef = await resolveSeason(db, body.season);
  const name = splitName(body);
  if (!name) {
    throw unprocessable('A driver needs a first name and a last name.', [
      { field: 'name', message: 'send a full name, or firstName and lastName' },
    ]);
  }

  const id = await db.withTransaction(actorId, async (tx) => {
    const result = await tx.execute(
      `INSERT INTO drivers (first_name, last_name, driver_number, country, date_of_birth, photo_url, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        name.firstName,
        name.lastName,
        body.number,
        body.country,
        body.dateOfBirth || null,
        body.photoUrl || null,
        body.isActive === undefined ? 1 : body.isActive ? 1 : 0,
      ],
    );
    const driverId = result.insertId;
    if (body.teamId) {
      if (!seasonRef.id) {
        throw unprocessable('The season for this seat does not exist.', [
          { field: 'season', message: `no season with year ${body.season}` },
        ]);
      }
      await tx.execute(
        'INSERT INTO driver_season_team (season_id, driver_id, team_id) VALUES (?, ?, ?)',
        [seasonRef.id, driverId, body.teamId],
      );
    }
    if (body.points !== undefined) await tx.execute(`INSERT INTO driver_standings (season_id,driver_id,team_id,points)
      VALUES (?,?,?,?)`,[seasonRef.id,driverId,body.teamId ?? null,body.points]);
    return driverId;
  });

  return find(db, id, body.season);
}

async function update(db, actorId, id, body) {
  const existing = await db.query(
    `SELECT d.id, d.first_name AS firstName, d.last_name AS lastName
       FROM drivers d WHERE d.id = ? LIMIT 1`,
    [id],
  );
  if (!existing[0]) throw notFound(`No driver with id ${id}.`);

  const seasonRef = await resolveSeason(db, body.season);
  const sets = [];
  const params = [];

  if (body.name || body.firstName || body.lastName) {
    const name = splitName(body, existing[0]);
    if (!name) {
      throw unprocessable('A driver needs a first name and a last name.', [
        { field: 'name', message: 'send a full name, or firstName and lastName' },
      ]);
    }
    sets.push('first_name = ?', 'last_name = ?');
    params.push(name.firstName, name.lastName);
  }
  if (body.number !== undefined) { sets.push('driver_number = ?'); params.push(body.number); }
  if (body.country !== undefined) { sets.push('country = ?'); params.push(body.country); }
  if (body.dateOfBirth !== undefined) { sets.push('date_of_birth = ?'); params.push(body.dateOfBirth || null); }
  if (body.photoUrl !== undefined) { sets.push('photo_url = ?'); params.push(body.photoUrl || null); }
  if (body.isActive !== undefined) { sets.push('is_active = ?'); params.push(body.isActive ? 1 : 0); }

  await db.withTransaction(actorId, async (tx) => {
    if (sets.length) {
      await tx.execute(`UPDATE drivers SET ${sets.join(', ')} WHERE id = ?`, [...params, id]);
    }
    if (body.teamId !== undefined) {
      if (body.teamId === null) {
        await tx.execute('DELETE FROM driver_season_team WHERE season_id = ? AND driver_id = ?', [seasonRef.id, id]);
      } else {
        await tx.execute(
          `INSERT INTO driver_season_team (season_id, driver_id, team_id) VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE team_id = VALUES(team_id)`,
          [seasonRef.id, id, body.teamId],
        );
      }
    }
    if (body.points !== undefined) await tx.execute(`INSERT INTO driver_standings (season_id,driver_id,team_id,points)
      VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE points=VALUES(points),team_id=VALUES(team_id)`,[seasonRef.id,id,body.teamId ?? null,body.points]);
  });

  return find(db, id, body.season);
}

// Used by POST /drivers/:id/image: the file is already stored, only the URL is saved.
async function setImage(db, actorId, id, imageUrl) {
  const existing = await db.query('SELECT id FROM drivers WHERE id = ? LIMIT 1', [id]);
  if (!existing[0]) throw notFound(`No driver with id ${id}.`);
  await db.withConnection(actorId, (tx) => tx.execute('UPDATE drivers SET photo_url = ? WHERE id = ?', [imageUrl, id]));
  return find(db, id);
}

async function remove(db, actorId, id) {
  const existing = await db.query('SELECT id FROM drivers WHERE id = ? LIMIT 1', [id]);
  if (!existing[0]) throw notFound(`No driver with id ${id}.`);

  const refs = await db.query(
    `SELECT (SELECT COUNT(*) FROM race_results WHERE driver_id = ?) AS results,
            (SELECT COUNT(*) FROM comments     WHERE driver_id = ?) AS comments,
            (SELECT COUNT(*) FROM favorites    WHERE driver_id = ?) AS favorites`,
    [id, id, id],
  );
  const counts = refs[0] || {};
  const used = Object.entries(counts).filter(([, value]) => Number(value) > 0);
  if (used.length) {
    throw conflict(
      `Driver ${id} is still referenced (${used.map(([name, value]) => `${name}: ${value}`).join(', ')}).`,
      used.map(([name, value]) => ({ field: name, message: `${value} row(s) still reference this driver` })),
    );
  }

  await db.withConnection(actorId, (tx) => tx.execute('DELETE FROM drivers WHERE id = ?', [id]));
}

module.exports = { list, get, find, create, update, setImage, remove, SORTABLE, DEFAULT_ORDER };
