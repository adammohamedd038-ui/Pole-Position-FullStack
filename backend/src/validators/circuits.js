'use strict';

const { z, pagination, sortQuery, searchField, empty } = require('./common');

// The four values the UI shows; the column is a MySQL ENUM with the same text.
const CIRCUIT_TYPES = [
  'Permanent racing circuit',
  'Street circuit',
  'Street and park circuit',
  'Street and permanent circuit',
];

const circuitType = z.enum(CIRCUIT_TYPES);

const listCircuitsQuery = z.object({
  ...pagination,
  ...sortQuery,
  q: searchField,
  country: empty(z.string().trim().max(60).optional()),
  type: empty(circuitType.optional()),
});

const circuitFields = z.object({
  name: z.string().trim().min(1).max(80),
  city: z.string().trim().min(1).max(60),
  country: z.string().trim().min(1).max(60),
  type: circuitType,
  lengthKm: z.union([z.coerce.number().min(0).max(30), z.null()]).optional(),
  laps: z.union([z.coerce.number().int().min(1).max(500), z.null()]).optional(),
});

const createCircuitBody = circuitFields;
const updateCircuitBody = circuitFields.partial().refine((body) => Object.keys(body).length > 0, {
  message: 'send at least one field to change',
});

module.exports = { listCircuitsQuery, createCircuitBody, updateCircuitBody, CIRCUIT_TYPES };
