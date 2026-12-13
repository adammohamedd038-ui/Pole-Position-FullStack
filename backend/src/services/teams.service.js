'use strict';

const { notFound, conflict } = require('../utils/errors');
const { buildMeta, offsetOf } = require('../utils/pagination');
const { resolveSeason } = require('./season.service');

const SORTABLE = {
  id: 't.id',
  name: 't.name',
  country: 't.country',
  points: 'points',
  position: 'position',
  createdAt: 't.created_at',
};

// rk.position, not the select alias: MySQL does not resolve an alias inside an
// ORDER BY expression, only a bare alias reference.
const DEFAULT_ORDER = 'rk.position IS NULL, rk.position ASC, t.name ASC';

const SELECT_TEAM = `
  SELECT t.id,
         t.name,
         t.short_name AS shortName,
         t.country,
         t.logo_url   AS logoUrl,
         t.created_at AS createdAt,
         t.updated_at AS updatedAt,
         COALESCE(ts.points, 0) AS points,
         rk.position AS position,
         (SELECT COUNT(*) FROM driver_season_team dst
           WHERE dst.team_id = t.id AND dst.season_id = ?) AS driverCount
    FROM teams t
    LEFT JOIN team_standings ts ON ts.team_id = t.id AND ts.season_id = ?
    LEFT JOIN (
      SELECT team_id, season_id, points,
             RANK() OVER (PARTITION BY season_id ORDER BY points DESC, wins DESC) AS position
        FROM team_standings
    ) rk ON rk.team_id = t.id AND rk.season_id = ?`;

function mapTeam(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    shortName: row.shortName ?? null,
    country: row.country,
    logoUrl: row.logoUrl ?? null,
    points: Number(row.points ?? 0),
    position: row.position === null || row.position === undefined ? null : Number(row.position),
    driverCount: Number(row.driverCount ?? 0),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function filters({ q, country }) {
  const conditions = [];
  const params = [];
  if (q) {
    conditions.push('t.name LIKE ?');
    params.push(`%${q}%`);
  }
  if (country) {
    conditions.push('t.country = ?');
    params.push(country);
  }
  return { sql: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '', params };
}

async function list(db, { page, limit, sort, q, country, season }) {
  const seasonRef = await resolveSeason(db, season);
  const where = filters({ q, country });
  const orderBy = sort ? `${sort.column} ${sort.direction}` : DEFAULT_ORDER;

  const countRows = await db.query(`SELECT COUNT(*) AS total FROM teams t ${where.sql}`, where.params);
  const rows = await db.query(
    `${SELECT_TEAM} ${where.sql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
    [seasonRef.id, seasonRef.id, seasonRef.id, ...where.params, limit, offsetOf(page, limit)],
  );

  const countries = await db.query('SELECT DISTINCT country FROM teams ORDER BY country');
  return {
    rows: rows.map(mapTeam),
    meta: buildMeta(countRows[0] ? countRows[0].total : 0, page, limit, {
      country: countries.map((row) => row.country),
    }),
  };
}

async function find(db, id, season) {
  const seasonRef = await resolveSeason(db, season);
  const rows = await db.query(`${SELECT_TEAM} WHERE t.id = ? LIMIT 1`, [seasonRef.id, seasonRef.id, seasonRef.id, id]);
  return mapTeam(rows[0]);
}

async function get(db, id, season) {
  const team = await find(db, id, season);
  if (!team) throw notFound(`No team with id ${id}.`);
  return team;
}

async function create(db, actorId, body) {
  const season = await resolveSeason(db);
  const id = await db.withTransaction(actorId, async tx => {
    const result = await tx.execute('INSERT INTO teams (name, short_name, country, logo_url) VALUES (?, ?, ?, ?)', [body.name,body.shortName ?? null,body.country,body.logoUrl ?? null]);
    if (body.points !== undefined) await tx.execute('INSERT INTO team_standings (season_id,team_id,points) VALUES (?,?,?)',[season.id,result.insertId,body.points]);
    return result.insertId;
  });
  return find(db,id);
}

async function update(db, actorId, id, body) {
  const existing = await db.query('SELECT id FROM teams WHERE id = ? LIMIT 1', [id]);
  if (!existing[0]) throw notFound(`No team with id ${id}.`);

  const sets = [];
  const params = [];
  if (body.name !== undefined) { sets.push('name = ?'); params.push(body.name); }
  if (body.shortName !== undefined) { sets.push('short_name = ?'); params.push(body.shortName); }
  if (body.country !== undefined) { sets.push('country = ?'); params.push(body.country); }
  if (body.logoUrl !== undefined) { sets.push('logo_url = ?'); params.push(body.logoUrl); }
  const season=await resolveSeason(db);
  await db.withTransaction(actorId,async tx=>{
    if(sets.length) await tx.execute(`UPDATE teams SET ${sets.join(', ')} WHERE id = ?`, [...params,id]);
    if(body.points !== undefined) await tx.execute(`INSERT INTO team_standings (season_id,team_id,points) VALUES (?,?,?) ON DUPLICATE KEY UPDATE points=VALUES(points)`,[season.id,id,body.points]);
  });
  return find(db, id);
}

// Used by POST /teams/:id/image: the file is already stored, only the URL is saved.
async function setImage(db, actorId, id, imageUrl) {
  const existing = await db.query('SELECT id FROM teams WHERE id = ? LIMIT 1', [id]);
  if (!existing[0]) throw notFound(`No team with id ${id}.`);
  await db.withConnection(actorId, (tx) => tx.execute('UPDATE teams SET logo_url = ? WHERE id = ?', [imageUrl, id]));
  return find(db, id);
}

async function remove(db, actorId, id) {
  const existing = await db.query('SELECT id FROM teams WHERE id = ? LIMIT 1', [id]);
  if (!existing[0]) throw notFound(`No team with id ${id}.`);

  const refs = await db.query(
    `SELECT (SELECT COUNT(*) FROM driver_season_team WHERE team_id = ?) AS drivers,
            (SELECT COUNT(*) FROM race_results       WHERE team_id = ?) AS results,
            (SELECT COUNT(*) FROM team_standings     WHERE team_id = ?) AS standings,
            (SELECT COUNT(*) FROM comments           WHERE team_id = ?) AS comments,
            (SELECT COUNT(*) FROM favorites          WHERE team_id = ?) AS favorites`,
    [id, id, id, id, id],
  );
  const counts = refs[0] || {};
  const used = Object.entries(counts).filter(([key, value]) => key !== 'standings' && Number(value) > 0);
  if (used.length) {
    throw conflict(
      `Team ${id} is still referenced (${used.map(([name, value]) => `${name}: ${value}`).join(', ')}).`,
      used.map(([name, value]) => ({ field: name, message: `${value} row(s) still reference this team` })),
    );
  }

  await db.withConnection(actorId, (tx) => tx.execute('DELETE FROM teams WHERE id = ?', [id]));
}

module.exports = { list, get, find, create, update, setImage, remove, SORTABLE, DEFAULT_ORDER };
