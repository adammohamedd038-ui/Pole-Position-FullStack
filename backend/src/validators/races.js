'use strict';

const { z, pagination, sortQuery, searchField, seasonField, empty, booleanField } = require('./common');

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'must be a date in the form YYYY-MM-DD')
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), 'must be a real calendar date');

// 'HH:MM' or 'HH:MM:SS', as stored in the TIME column.
const timeOfDay = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, 'must be a time in the form HH:MM or HH:MM:SS');

const listRacesQuery = z.object({
  ...pagination,
  ...sortQuery,
  q: searchField,
  season: seasonField,
  status: empty(z.enum(['Completed', 'Upcoming']).optional()),
  location: empty(z.string().trim().max(121).optional()),
});

const raceFields = z.object({
  seasonId: z.coerce.number().int().positive(),
  circuitId: z.coerce.number().int().positive(),
  round: z.coerce.number().int().min(1).max(60),
  name: z.string().trim().min(1).max(80),
  date: isoDate,
  startTime: z.union([timeOfDay, z.null()]).optional(),
  isSprint: booleanField.optional(),
});

const createRaceBody = raceFields;
const updateRaceBody = raceFields.partial().refine((body) => Object.keys(body).length > 0, {
  message: 'send at least one field to change',
});

// PUT /races/:id/results sends the whole classification.
const RESULT_STATUSES = ['finished', 'lapped', 'dnf', 'dns', 'dsq'];

const raceResultInput = z.object({
  driverId: z.coerce.number().int().positive(),
  teamId: z.coerce.number().int().positive(),
  grid: z.union([z.coerce.number().int().min(0).max(99), z.null()]).optional(),
  position: z.union([z.coerce.number().int().min(1).max(99), z.null()]).optional(),
  points: z.coerce.number().min(0).max(50).optional(),
  status: z.enum(RESULT_STATUSES).optional(),
  fastestLap: booleanField.optional(),
});

const replaceResultsBody = z
  .array(raceResultInput)
  .max(40, 'a classification cannot hold more than 40 rows')
  .refine((rows) => new Set(rows.map((row) => row.driverId)).size === rows.length, {
    message: 'a driver can appear only once in a classification',
  });

module.exports = {
  listRacesQuery,
  createRaceBody,
  updateRaceBody,
  replaceResultsBody,
  RESULT_STATUSES,
  isoDate,
  timeOfDay,
};
