'use strict';

const { createTestApp, login, bearer } = require('./helpers/api');

describe('catalogue reads', () => {
  const { api, db } = createTestApp();
  afterAll(() => db.close());

  test('GET /api/v1/drivers pages the seeded grid', async () => {
    const response = await api.get('/api/v1/drivers?size=5');
    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(5);
    expect(response.body.total).toBeGreaterThanOrEqual(20);
    expect(response.body.data[0]).toHaveProperty('name');
  });

  test('GET /api/v1/drivers/:id returns one driver', async () => {
    const response = await api.get('/api/v1/drivers/1');
    expect(response.status).toBe(200);
    expect(response.body.id).toBe(1);
  });

  test('an unknown id answers 404, not an empty object', async () => {
    const response = await api.get('/api/v1/drivers/999999');
    expect(response.status).toBe(404);
  });

  test('the seasons list carries the seeded years', async () => {
    const response = await api.get('/api/v1/seasons');
    expect(response.status).toBe(200);
    expect(response.body.length).toBeGreaterThanOrEqual(1);
    expect(response.body[0]).toHaveProperty('year');
  });

  test('standings answer for the current season', async () => {
    const response = await api.get('/api/v1/standings');
    expect(response.status).toBe(200);
    expect(Array.isArray(response.body.drivers)).toBe(true);
    expect(Array.isArray(response.body.teams)).toBe(true);
  });

  test('a search narrows the driver list', async () => {
    const all = await api.get('/api/v1/drivers?size=100');
    const name = all.body.data[0].name.split(' ')[0];
    const filtered = await api.get(`/api/v1/drivers?q=${encodeURIComponent(name)}`);
    expect(filtered.status).toBe(200);
    expect(filtered.body.total).toBeLessThanOrEqual(all.body.total);
    expect(filtered.body.data.length).toBeGreaterThan(0);
  });

  test('a staff account can create a circuit and delete it again', async () => {
    const session = await login(api, 'staff');
    const created = await api
      .post('/api/v1/circuits')
      .set(bearer(session.accessToken))
      .send({ name: 'Jest Test Circuit', location: 'Test City, Testland', country: 'Testland', type: 'Street circuit' });
    expect([200, 201]).toContain(created.status);
    const id = created.body.id;
    // Deleting is an administrator action; staff may create and edit.
    const denied = await api.delete(`/api/v1/circuits/${id}`).set(bearer(session.accessToken));
    expect(denied.status).toBe(403);

    const admin = await login(api, 'admin');
    const removed = await api.delete(`/api/v1/circuits/${id}`).set(bearer(admin.accessToken));
    expect([200, 204]).toContain(removed.status);
  });
});
