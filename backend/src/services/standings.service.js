'use strict';

const { buildMeta } = require('../utils/pagination');
const { resolveSeason } = require('./season.service');

// Championship tables.
//
// source=table (default) reads the aggregates Task 1 stores, with the position
// derived by RANK() inside v_driver_standings / v_team_standings.
// source=results recomputes the same table straight from race_results with
// GROUP BY, which is the relational query Task 2 asks for and stays correct even
// when the standings tables have not been refreshed after a result change.

const DRIVER_QUERY = `
  SELECT v.position,
         v.driver_id     AS driverId,
         v.driver_name   AS driverName,
         v.driver_number AS number,
         v.team_id       AS teamId,
         v.team_name     AS teamName,
         v.points,
         v.wins,
         v.year          AS season
    FROM v_driver_standings v
   WHERE v.season_id = ?
   ORDER BY v.position ASC, v.driver_name ASC
   LIMIT ?`;

const DRIVER_FROM_RESULTS = `
  SELECT RANK() OVER (ORDER BY SUM(rr.points) DESC, SUM(rr.finish_position = 1) DESC) AS position,
         d.id            AS driverId,
         d.full_name     AS driverName,
         d.driver_number AS number,
         rr.team_id      AS teamId,
         t.name          AS teamName,
         SUM(rr.points)  AS points,
         SUM(rr.finish_position = 1) AS wins,
         s.year          AS season
    FROM race_results rr
    JOIN races   r ON r.id = rr.race_id
    JOIN seasons s ON s.id = r.season_id
    JOIN drivers d ON d.id = rr.driver_id
    JOIN teams   t ON t.id = rr.team_id
   WHERE r.season_id = ?
   GROUP BY d.id, d.full_name, d.driver_number, rr.team_id, t.name, s.year
   ORDER BY position ASC, driverName ASC
   LIMIT ?`;

const TEAM_QUERY = `
  SELECT v.position,
         v.team_id   AS teamId,
         v.team_name AS teamName,
         v.country,
         v.points,
         v.wins,
         v.year      AS season
    FROM v_team_standings v
   WHERE v.season_id = ?
   ORDER BY v.position ASC, v.team_name ASC
   LIMIT ?`;

const TEAM_FROM_RESULTS = `
  SELECT RANK() OVER (ORDER BY SUM(rr.points) DESC, SUM(rr.finish_position = 1) DESC) AS position,
         t.id           AS teamId,
         t.name         AS teamName,
         t.country,
         SUM(rr.points) AS points,
         SUM(rr.finish_position = 1) AS wins,
         s.year         AS season
    FROM race_results rr
    JOIN races   r ON r.id = rr.race_id
    JOIN seasons s ON s.id = r.season_id
    JOIN teams   t ON t.id = rr.team_id
   WHERE r.season_id = ?
   GROUP BY t.id, t.name, t.country, s.year
   ORDER BY position ASC, teamName ASC
   LIMIT ?`;

const num = (value) => (value === null || value === undefined ? 0 : Number(value));

function mapDriverStanding(row) {
  return {
    position: Number(row.position),
    driverId: row.driverId,
    driverName: row.driverName,
    number: row.number,
    team: row.teamId ? { id: row.teamId, name: row.teamName } : null,
    points: num(row.points),
    wins: Number(row.wins ?? 0),
    season: row.season,
  };
}

function mapTeamStanding(row) {
  return {
    position: Number(row.position),
    teamId: row.teamId,
    teamName: row.teamName,
    country: row.country,
    points: num(row.points),
    wins: Number(row.wins ?? 0),
    season: row.season,
  };
}

async function driverStandings(db, { season, limit, source }) {
  const seasonRef = await resolveSeason(db, season);
  if (!seasonRef.id) {
    return { rows: [], meta: buildMeta(0, 1, limit) };
  }
  const sql = source === 'results' ? DRIVER_FROM_RESULTS : DRIVER_QUERY;
  const rows = await db.query(sql, [seasonRef.id, limit]);
  const countRows = await db.query('SELECT COUNT(*) AS total FROM driver_standings WHERE season_id = ?', [seasonRef.id]);
  return {
    rows: rows.map(mapDriverStanding),
    meta: buildMeta(countRows[0] ? countRows[0].total : rows.length, 1, limit),
  };
}

async function teamStandings(db, { season, limit, source }) {
  const seasonRef = await resolveSeason(db, season);
  if (!seasonRef.id) {
    return { rows: [], meta: buildMeta(0, 1, limit) };
  }
  const sql = source === 'results' ? TEAM_FROM_RESULTS : TEAM_QUERY;
  const rows = await db.query(sql, [seasonRef.id, limit]);
  const countRows = await db.query('SELECT COUNT(*) AS total FROM team_standings WHERE season_id = ?', [seasonRef.id]);
  return {
    rows: rows.map(mapTeamStanding),
    meta: buildMeta(countRows[0] ? countRows[0].total : rows.length, 1, limit),
  };
}

module.exports = { driverStandings, teamStandings };
