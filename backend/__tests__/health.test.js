'use strict';

const { createTestApp } = require('./helpers/api');

describe('health and error envelope', () => {
  const { api, db } = createTestApp();
  afterAll(() => db.close());

  test('GET /api/health reports the database and the Task 4 schema', async () => {
    const response = await api.get('/api/health');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: 'ok', database: 'up', schema: 'task4' });
  });

  test('the versioned twin /api/v1/health answers the same', async () => {
    const response = await api.get('/api/v1/health');
    expect(response.status).toBe(200);
    expect(response.body.status).toBe('ok');
  });

  test('an unknown route answers the JSON error envelope, not HTML', async () => {
    const response = await api.get('/api/v1/does-not-exist');
    expect(response.status).toBe(404);
    expect(typeof response.body.error.message).toBe('string');
  });
});
