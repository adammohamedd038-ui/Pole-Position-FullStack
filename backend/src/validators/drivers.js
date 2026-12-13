'use strict';

const { z, pagination, sortQuery, searchField, seasonField, empty, booleanField } = require('./common');

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'must be a date in the form YYYY-MM-DD')
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), 'must be a real calendar date');

const listDriversQuery = z.object({
  ...pagination,
  ...sortQuery,
  q: searchField,
  team: empty(z.string().trim().max(60).optional()),
  country: empty(z.string().trim().max(60).optional()),
  season: seasonField,
});

// POST /drivers. The client may send one full name or the two parts; the
// service splits it into first_name / last_name for the generated column.
const driverFields = z.object({
    name: z.string().trim().min(3).max(81).optional(),
    firstName: z.string().trim().min(1).max(40).optional(),
    lastName: z.string().trim().min(1).max(40).optional(),
    number: z.coerce.number().int().min(1).max(99),
    country: z.string().trim().min(1).max(60),
    teamId: z.union([z.coerce.number().int().positive(), z.null()]).optional(),
    season: seasonField,
    dateOfBirth: z.union([isoDate, z.null()]).optional(),
    photoUrl: z.union([z.string().trim().url().max(255), z.null()]).optional(),
  isActive: z.coerce.boolean().optional(),
});

const createDriverBody = driverFields.refine(
  (body) => Boolean(body.name) || Boolean(body.firstName && body.lastName),
  { message: 'send either name, or firstName and lastName', path: ['name'] },
);

const updateDriverBody = driverFields
  .partial()
  .refine((body) => Object.keys(body).length > 0, { message: 'send at least one field to change' });

module.exports = { listDriversQuery, createDriverBody, updateDriverBody };
