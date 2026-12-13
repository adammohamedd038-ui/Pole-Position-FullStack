'use strict';

// Jest configuration for the API suite.
//
// The suite runs against a REAL MySQL server, on a database of its own
// (pole_position_test by default): __tests__/setup/env.js points DB_NAME at the
// test database before any src/ module is loaded, and the global setup drops and
// rebuilds it from backend/sql/01..05 with scripts/db-setup.js.
//
//   npm run test:api      this suite (needs MySQL running)
//   npm test              the older node:test suite (no database needed)

module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/__tests__'],
  testMatch: ['**/*.test.js'],
  // One worker: the files share one database, so they must not overlap.
  maxWorkers: 1,
  testTimeout: 30000,
  globalSetup: '<rootDir>/__tests__/setup/global-setup.js',
  globalTeardown: '<rootDir>/__tests__/setup/global-teardown.js',
  setupFiles: ['<rootDir>/__tests__/setup/env.js'],
  clearMocks: true,
  verbose: true,
};
