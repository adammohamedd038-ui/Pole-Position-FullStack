'use strict';

const { z } = require('zod');

// Query strings arrive as text (or as an array when a parameter is repeated).
// empty() turns "" into undefined so ?q= means "no search", not "search for nothing".
const empty = (schema) => z.preprocess((value) => (value === '' ? undefined : value), schema);

const pageField = empty(z.coerce.number().int().min(1).optional());
const limitField = empty(z.coerce.number().int().min(1).max(100).optional());
const searchField = empty(z.string().trim().max(60).optional());
const sortField = empty(z.string().trim().max(40).optional());
const seasonField = empty(z.coerce.number().int().min(1950).max(2100).optional());
const text = (max) => z.string().trim().min(1).max(max);
const optionalText = (max) => z.string().trim().max(max).optional();
const nullableText = (max) => z.union([z.string().trim().max(max), z.null()]).optional();

const pagination = { page: pageField, limit: limitField };

// Boolean from JSON or from a multipart text field. z.coerce.boolean() would turn
// the string "false" into true (Boolean("false") === true), so the text values
// are read explicitly.
const booleanField = z.preprocess((value) => {
  if (typeof value === 'string') {
    const text = value.trim().toLowerCase();
    if (['1', 'true', 'yes', 'on'].includes(text)) return true;
    if (['0', 'false', 'no', 'off', ''].includes(text)) return false;
  }
  return value;
}, z.boolean());

const idParams = z.object({ id: z.coerce.number().int().positive() });

// Sort keys are whitelisted per resource and mapped to a real column there;
// this schema only checks the shape of the string.
const sortQuery = { sort: sortField };

module.exports = {
  z,
  empty,
  text,
  optionalText,
  nullableText,
  pageField,
  limitField,
  searchField,
  sortField,
  seasonField,
  pagination,
  sortQuery,
  booleanField,
  idParams,
};
