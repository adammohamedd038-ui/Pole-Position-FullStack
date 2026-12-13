'use strict';

const { notFound, conflict } = require('../utils/errors');
const { buildMeta, offsetOf } = require('../utils/pagination');
const { resolveSeason } = require('./season.service');

const SORTABLE = {
  id: 'c.id',
  name: 'c.name',
  country: 'c.country',
  city: 'c.city',
  type: 'c.circuit_type',
  lengthKm: 'c.length_km',
  laps: 'c.laps',
  createdAt: 'c.created_at',
};

const DEFAULT_ORDER = 'c.name ASC';

// location is a stored generated column (city + country), so the API reads it
// instead of rebuilding the string in JavaScript.
const SELECT_CIRCUIT = `
  SELECT c.id, c.name, c.city, c.country, c.location,
         c.circuit_type AS type, c.length_km AS lengthKm, c.laps, c.image_url AS imageUrl,
         c.created_at AS createdAt, c.updated_at AS updatedAt
    FROM circuits c`;

function mapCircuit(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    city: row.city,
    country: row.country,
    location: row.location,
    type: row.type,
    lengthKm: row.lengthKm === null || row.lengthKm === undefined ? null : Number(row.lengthKm),
    laps: row.laps === null || row.laps === undefined ? null : Number(row.laps),
    imageUrl: row.imageUrl ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function filters({ q, country, type, seasonId }) {
  const conditions = [];
  const params = [];
  if (q) {
    conditions.push('c.name LIKE ?');
    params.push(`%${q}%`);
  }
  if (seasonId) {
    // A circuit belongs to a season when at least one race of that season is there.
    conditions.push('c.id IN (SELECT r.circuit_id FROM races r WHERE r.season_id = ?)');
    params.push(seasonId);
  }
  if (country) {
    conditions.push('c.country = ?');
    params.push(country);
  }
  if (type) {
    conditions.push('c.circuit_type = ?');
    params.push(type);
  }
  return { sql: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '', params };
}

async function list(db, { page, limit, sort, q, country, type, season }) {
  // A circuit exists across seasons, so the list is only season-scoped when the
  // caller names one (the Circuits page offers "All Seasons" plus each year).
  const scoped = season !== undefined && season !== null;
  const seasonRef = scoped ? await resolveSeason(db, season) : null;
  if (scoped && !seasonRef?.id) return { rows: [], meta: buildMeta(0, page, limit) };
  const seasonId = seasonRef?.id ?? null;

  const where = filters({ q, country, type, seasonId });
  const orderBy = sort ? `${sort.column} ${sort.direction}` : DEFAULT_ORDER;

  const countRows = await db.query(`SELECT COUNT(*) AS total FROM circuits c ${where.sql}`, where.params);
  const rows = await db.query(
    `${SELECT_CIRCUIT} ${where.sql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
    [...where.params, limit, offsetOf(page, limit)],
  );

  // The country / type menus follow the same season as the list.
  const optionQuery = (column) =>
    seasonId
      ? [`SELECT DISTINCT c.${column} AS v FROM circuits c JOIN races r ON r.circuit_id = c.id WHERE r.season_id = ? ORDER BY v`, [seasonId]]
      : [`SELECT DISTINCT ${column} AS v FROM circuits ORDER BY v`, []];
  const countries = await db.query(...optionQuery('country'));
  const types = await db.query(...optionQuery('circuit_type'));
  return {
    rows: rows.map(mapCircuit),
    meta: buildMeta(countRows[0] ? countRows[0].total : 0, page, limit, {
      country: countries.map((row) => row.v),
      type: types.map((row) => row.v),
    }),
  };
}

async function find(db, id) {
  const rows = await db.query(`${SELECT_CIRCUIT} WHERE c.id = ? LIMIT 1`, [id]);
  return mapCircuit(rows[0]);
}

async function get(db, id) {
  const circuit = await find(db, id);
  if (!circuit) throw notFound(`No circuit with id ${id}.`);
  return circuit;
}

async function create(db, actorId, body) {
  const result = await db.withConnection(actorId, (tx) =>
    tx.execute(
      'INSERT INTO circuits (name, city, country, circuit_type, length_km, laps) VALUES (?, ?, ?, ?, ?, ?)',
      [body.name, body.city, body.country, body.type, body.lengthKm ?? null, body.laps ?? null],
    ),
  );
  return find(db, result.insertId);
}

async function update(db, actorId, id, body) {
  const existing = await db.query('SELECT id FROM circuits WHERE id = ? LIMIT 1', [id]);
  if (!existing[0]) throw notFound(`No circuit with id ${id}.`);

  const sets = [];
  const params = [];
  if (body.name !== undefined) { sets.push('name = ?'); params.push(body.name); }
  if (body.city !== undefined) { sets.push('city = ?'); params.push(body.city); }
  if (body.country !== undefined) { sets.push('country = ?'); params.push(body.country); }
  if (body.type !== undefined) { sets.push('circuit_type = ?'); params.push(body.type); }
  if (body.lengthKm !== undefined) { sets.push('length_km = ?'); params.push(body.lengthKm); }
  if (body.laps !== undefined) { sets.push('laps = ?'); params.push(body.laps); }
  if (sets.length) {
    await db.withConnection(actorId, (tx) =>
      tx.execute(`UPDATE circuits SET ${sets.join(', ')} WHERE id = ?`, [...params, id]),
    );
  }
  return find(db, id);
}

// Used by POST /circuits/:id/image: the file is already stored, only the URL is saved.
async function setImage(db, actorId, id, imageUrl) {
  const existing = await db.query('SELECT id FROM circuits WHERE id = ? LIMIT 1', [id]);
  if (!existing[0]) throw notFound(`No circuit with id ${id}.`);
  await db.withConnection(actorId, (tx) => tx.execute('UPDATE circuits SET image_url = ? WHERE id = ?', [imageUrl, id]));
  return find(db, id);
}

async function remove(db, actorId, id) {
  const existing = await db.query('SELECT id FROM circuits WHERE id = ? LIMIT 1', [id]);
  if (!existing[0]) throw notFound(`No circuit with id ${id}.`);

  const refs = await db.query(
    `SELECT (SELECT COUNT(*) FROM races    WHERE circuit_id = ?) AS races,
            (SELECT COUNT(*) FROM comments WHERE circuit_id = ?) AS comments`,
    [id, id],
  );
  const counts = refs[0] || {};
  const used = Object.entries(counts).filter(([, value]) => Number(value) > 0);
  if (used.length) {
    throw conflict(
      `Circuit ${id} is still referenced (${used.map(([name, value]) => `${name}: ${value}`).join(', ')}).`,
      used.map(([name, value]) => ({ field: name, message: `${value} row(s) still reference this circuit` })),
    );
  }

  await db.withConnection(actorId, (tx) => tx.execute('DELETE FROM circuits WHERE id = ?', [id]));
}

module.exports = { list, get, find, create, update, setImage, remove, SORTABLE, DEFAULT_ORDER };
