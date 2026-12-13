'use strict';

const { createTestApp, login, bearer, PNG } = require('./helpers/api');

// News, likes, comments and favourites live in MySQL, not in the browser.
describe('news, likes, comments and favourites', () => {
  const { api, db } = createTestApp();
  afterAll(() => db.close());

  test('staff publish a post with a picture and the live notice appears', async () => {
    const session = await login(api, 'staff');
    const created = await api
      .post('/api/v1/news')
      .set(bearer(session.accessToken))
      .field('caption', 'Jest test post')
      .attach('image', PNG, 'post.png');
    expect(created.status).toBe(201);
    expect(created.body.caption).toBe('Jest test post');

    const notices = await api.get('/api/v1/notifications');
    expect(notices.body.some(notice => String(notice.message).includes('Jest test post'))).toBe(true);
  });

  test('a like toggles on and off for the same account', async () => {
    const session = await login(api, 'user');
    const first = await api.post('/api/v1/news/1/like').set(bearer(session.accessToken));
    expect(first.status).toBe(200);
    expect(typeof first.body.liked).toBe('boolean');
    const second = await api.post('/api/v1/news/1/like').set(bearer(session.accessToken));
    expect(second.body.liked).toBe(!first.body.liked);
  });

  test('a comment is stored and comes back in the discussion list', async () => {
    const session = await login(api, 'user');
    const text = `Jest comment ${Date.now()}`;
    const created = await api.post('/api/v1/comments').set(bearer(session.accessToken)).send({ key: 'news-1', text });
    expect(created.status).toBe(201);
    expect(created.body.text).toBe(text);

    const list = await api.get('/api/v1/comments?key=news-1');
    expect(list.status).toBe(200);
    expect(list.body.some(comment => comment.text === text)).toBe(true);
  });

  test('a comment needs a valid discussion key', async () => {
    const session = await login(api, 'user');
    const response = await api.post('/api/v1/comments').set(bearer(session.accessToken)).send({ key: 'nonsense', text: 'hello' });
    expect(response.status).toBe(400);
  });

  test('favourites are stored on the server for the account', async () => {
    const session = await login(api, 'user');
    await api.put('/api/v1/favorites/2').set(bearer(session.accessToken));
    const list = await api.get('/api/v1/favorites').set(bearer(session.accessToken));
    expect(list.status).toBe(200);
    expect(list.body.drivers.some(driver => driver.id === 2)).toBe(true);

    await api.delete('/api/v1/favorites/2').set(bearer(session.accessToken));
    const after = await api.get('/api/v1/favorites').set(bearer(session.accessToken));
    expect(after.body.drivers.some(driver => driver.id === 2)).toBe(false);
  });

  test('an anonymous visitor can read news but cannot like it', async () => {
    const list = await api.get('/api/v1/news');
    expect(list.status).toBe(200);
    const like = await api.post('/api/v1/news/1/like');
    expect(like.status).toBe(401);
  });
});
