'use strict';

const { z, pagination, sortQuery, searchField, seasonField, empty } = require('./common');

const listTeamsQuery = z.object({
  ...pagination,
  ...sortQuery,
  q: searchField,
  country: empty(z.string().trim().max(60).optional()),
  season: seasonField,
});

const teamFields = z.object({
  name: z.string().trim().min(1).max(60),
  shortName: z.union([z.string().trim().min(1).max(20), z.null()]).optional(),
  country: z.string().trim().min(1).max(60),
  logoUrl: z.union([z.string().trim().url().max(255), z.null()]).optional(),
});

const createTeamBody = teamFields;
const updateTeamBody = teamFields.partial().refine((body) => Object.keys(body).length > 0, {
  message: 'send at least one field to change',
});

module.exports = { listTeamsQuery, createTeamBody, updateTeamBody };
