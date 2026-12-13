'use strict';

const { createTestApp, login, bearer, PNG, jobsToken } = require('./helpers/api');

// Task 4: picture upload, the live-notice feed and the reminder job, over HTTP.
describe('Task 4 endpoints', () => {
  const { api, db } = createTestApp();
  afterAll(() => db.close());

  test('an upload needs a signed-in staff account', async () => {
    const anonymous = await api.post('/api/v1/drivers/1/image').attach('image', PNG, 'x.png');
    expect(anonymous.status).toBe(401);

    const session = await login(api, 'user');
    const asUser = await api.post('/api/v1/drivers/1/image').set(bearer(session.accessToken)).attach('image', PNG, 'x.png');
    expect(asUser.status).toBe(403);
  });

  test('a file that is not an image is refused', async () => {
    const session = await login(api, 'staff');
    const response = await api
      .post('/api/v1/drivers/1/image')
      .set(bearer(session.accessToken))
      .attach('image', Buffer.from('not an image at all'), 'notes.txt');
    expect(response.status).toBe(400);
  });

  test('a real image is stored and the URL is saved on the row', async () => {
    const session = await login(api, 'staff');
    // No CLOUDINARY_URL in the test environment, so this is the local /uploads fallback.
    const response = await api.post('/api/v1/drivers/1/image').set(bearer(session.accessToken)).attach('image', PNG, 'driver.png');
    expect(response.status).toBe(200);
    expect(response.body.imageUrl).toMatch(/\/uploads\/[0-9a-f-]+\.png$/);
  });

  test('the reminder job route is closed without the shared token', async () => {
    expect(jobsToken).toBeTruthy();
    const response = await api.post('/api/v1/jobs/race-reminders');
    expect(response.status).toBe(401);
    expect(response.body.error.message).toMatch(/invalid jobs token/i);
  });

  test('a wrong shared token is refused', async () => {
    const response = await api.post('/api/v1/jobs/race-reminders').set('x-jobs-token', 'not-the-token');
    expect(response.status).toBe(401);
  });

  test('the reminder job answers with its result when the token is right', async () => {
    const response = await api.post('/api/v1/jobs/race-reminders').set('x-jobs-token', jobsToken);
    expect(response.status).toBe(200);
    expect(response.body.job).toBe('race-reminders');
    expect(response.body.result).toHaveProperty('emailsSent');
  });

  test('the dashboard job button is admin-only', async () => {
    const staff = await login(api, 'staff');
    const denied = await api.post('/api/v1/dashboard/jobs/race-reminders').set(bearer(staff.accessToken));
    expect(denied.status).toBe(403);

    const admin = await login(api, 'admin');
    const allowed = await api.post('/api/v1/dashboard/jobs/race-reminders').set(bearer(admin.accessToken));
    expect(allowed.status).toBe(200);
    expect(allowed.body.result).toHaveProperty('mode', 'off');
  });

  test('the live notice feed is readable', async () => {
    const response = await api.get('/api/v1/notifications');
    expect(response.status).toBe(200);
    expect(Array.isArray(response.body)).toBe(true);
  });
});
