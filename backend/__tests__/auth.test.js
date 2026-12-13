'use strict';

const { createTestApp, login, bearer } = require('./helpers/api');

describe('authentication and roles', () => {
  const { api, db } = createTestApp();
  afterAll(() => db.close());

  test('the three seeded roles can log in and get a token', async () => {
    const admin = await login(api, 'admin');
    const staff = await login(api, 'staff');
    const user = await login(api, 'user');
    expect(admin.user.role).toBe('admin');
    expect(staff.user.role).toBe('staff');
    expect(user.user.role).toBe('user');
    for (const session of [admin, staff, user]) {
      expect(typeof session.accessToken).toBe('string');
      expect(session.accessToken.split('.')).toHaveLength(3);
    }
  });

  test('a wrong password is rejected without saying which field was wrong', async () => {
    const response = await api.post('/api/v1/auth/login').send({ email: 'admin@pole.test', password: 'wrong-password' });
    expect(response.status).toBe(401);
    expect(response.body.error.message).toMatch(/invalid email or password/i);
  });

  test('GET /api/v1/auth/me returns the account behind the token', async () => {
    const session = await login(api, 'staff');
    const response = await api.get('/api/v1/auth/me').set(bearer(session.accessToken));
    expect(response.status).toBe(200);
    expect(response.body.email).toBe('staff@pole.test');
  });

  test('a forged token is refused', async () => {
    const session = await login(api, 'user');
    const [header, , signature] = session.accessToken.split('.');
    const forged = [header, Buffer.from(JSON.stringify({ sub: '1', iss: 'pole-position-api' })).toString('base64url'), signature].join('.');
    const response = await api.get('/api/v1/auth/me').set(bearer(forged));
    expect(response.status).toBe(401);
  });

  test('writing without a token answers 401', async () => {
    const response = await api.post('/api/v1/drivers').send({ name: 'No Token' });
    expect(response.status).toBe(401);
  });

  test('a normal account cannot use a staff route', async () => {
    const session = await login(api, 'user');
    const response = await api.post('/api/v1/drivers').set(bearer(session.accessToken)).send({ name: 'Not Allowed' });
    expect(response.status).toBe(403);
  });

  test('registration creates a normal account', async () => {
    const email = `new-fan-${Date.now()}@pole.test`;
    const response = await api.post('/api/v1/auth/register').send({ name: 'New Fan', email, password: 'Fan12345!' });
    expect(response.status).toBe(201);
    expect(response.body.user.role).toBe('user');
    expect(response.body.accessToken).toBeTruthy();

    // Leave the database as it was: this account must not leak into other suites.
    await db.withConnection(null, tx => tx.execute('DELETE FROM users WHERE email = ?', [email]));
  });
});
