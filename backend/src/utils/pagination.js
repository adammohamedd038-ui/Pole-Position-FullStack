'use strict';

// page / limit / sort parsing shared by every list endpoint.
// page default 1, limit default 6 (max 100), as the OpenAPI spec requires.

const { badRequest } = require('./errors');

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 6;
const MAX_LIMIT = 100;

function toInt(value) {
  if (value === undefined || value === null || value === '') return undefined;
  if (Array.isArray(value)) return NaN; // repeated ?page=1&page=2 is a bad request
  const n = Number(value);
  return Number.isInteger(n) ? n : NaN;
}

function parsePage(raw) {
  const page = toInt(raw);
  if (page === undefined) return DEFAULT_PAGE;
  if (!Number.isInteger(page) || page < 1) {
    throw badRequest('page must be a whole number greater than 0.', [{ field: 'page', message: 'must be an integer >= 1' }]);
  }
  return page;
}

function parseLimit(raw, fallback = DEFAULT_LIMIT) {
  const limit = toInt(raw);
  if (limit === undefined) return fallback;
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    throw badRequest(`limit must be a whole number between 1 and ${MAX_LIMIT}.`, [
      { field: 'limit', message: `must be an integer between 1 and ${MAX_LIMIT}` },
    ]);
  }
  return limit;
}

// "sort=-points" -> { column: 'points', direction: 'DESC' } using a whitelist, so
// a query parameter can never become part of the SQL text.
function parseSort(raw, allowed, fallback) {
  if (raw === undefined || raw === '') return fallback;
  if (Array.isArray(raw) || typeof raw !== 'string') {
    throw badRequest('sort must be a single field name.', [{ field: 'sort', message: 'must be a string' }]);
  }
  const descending = raw.startsWith('-');
  const field = descending ? raw.slice(1) : raw;
  const column = Object.hasOwn(allowed, field) ? allowed[field] : undefined;
  if (!column) {
    throw badRequest(`Cannot sort by "${field}".`, [
      { field: 'sort', message: `must be one of: ${Object.keys(allowed).join(', ')} (prefix with - for descending)` },
    ]);
  }
  return { column, direction: descending ? 'DESC' : 'ASC' };
}

function buildMeta(total, page, limit, filters) {
  const safeTotal = Number(total) || 0;
  const meta = {
    page,
    limit,
    total: safeTotal,
    pages: safeTotal === 0 ? 0 : Math.ceil(safeTotal / limit),
  };
  if (filters) meta.filters = filters;
  return meta;
}

const offsetOf = (page, limit) => (page - 1) * limit;

module.exports = { parsePage, parseLimit, parseSort, buildMeta, offsetOf, DEFAULT_LIMIT, MAX_LIMIT };
