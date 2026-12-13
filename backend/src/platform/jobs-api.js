'use strict';
// A scheduler outside the app can run the background jobs over HTTPS with a
// shared token. Free hosts stop the process when the site is idle, so an
// in-process cron is not reliable there; see .github/workflows/reminders.yml.
// Without JOBS_TOKEN in the environment these routes do not exist (404).
const express = require('express');
const crypto = require('node:crypto');
const rateLimit = require('express-rate-limit');
const config = require('../platform-config');
const { ApiError, wrap } = require('../middleware/frontend-error');

module.exports = (live) => {
  const router = express.Router();
  const limiter = rateLimit({ windowMs: 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false });

  const check = (req, _res, next) => {
    if (!config.jobsToken) return next(new ApiError(404, `Route not found: POST ${req.originalUrl}`));
    const given = Buffer.from(String(req.get('x-jobs-token') || ''));
    const wanted = Buffer.from(config.jobsToken);
    const ok = given.length === wanted.length && crypto.timingSafeEqual(given, wanted);
    return ok ? next() : next(new ApiError(401, 'Invalid jobs token'));
  };

  const job = (name, run) =>
    router.post(`/${name}`, limiter, check, wrap(async (_req, res) => res.json({ job: name, result: await run() })));

  job('race-reminders', () => live.raceReminders());
  job('weekly-digest', () => live.weeklyDigest());
  return router;
};
