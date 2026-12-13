'use strict';

const { notFound, forbidden } = require('../utils/errors');
const { buildMeta, offsetOf } = require('../utils/pagination');

const SORTABLE = {
  id: 'n.id',
  title: 'n.title',
  publishedAt: 'n.published_at',
  likeCount: 'like_count',
  commentCount: 'comment_count',
};

const DEFAULT_ORDER = 'n.published_at IS NULL, n.published_at DESC, n.id DESC';

// v_news_feed (Task 1) already counts likes and comments and joins the author.
const SELECT_NEWS = `
  SELECT n.id, n.title, n.slug, n.body, n.image_url AS imageUrl,
         n.is_published AS isPublished, n.published_at AS publishedAt,
         n.created_at AS createdAt, n.updated_at AS updatedAt,
         n.author_id AS authorId, n.author_name AS authorName,
         n.like_count AS likeCount, n.comment_count AS commentCount,
         EXISTS (SELECT 1 FROM likes l WHERE l.news_id = n.id AND l.user_id = ?) AS likedByMe
    FROM v_news_feed n`;

function mapNews(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    body: row.body,
    imageUrl: row.imageUrl ?? null,
    author: { id: row.authorId, name: row.authorName },
    publishedAt: row.publishedAt ?? null,
    isPublished: Boolean(row.isPublished),
    likeCount: Number(row.likeCount ?? 0),
    commentCount: Number(row.commentCount ?? 0),
    likedByMe: Boolean(row.likedByMe),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

const isEditor = (user) => Boolean(user && (user.role === 'staff' || user.role === 'super_admin'));

function slugify(title) {
  return title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 150) || 'post';
}

async function uniqueSlug(db, title, ignoreId) {
  const base = slugify(title);
  let candidate = base;
  for (let attempt = 2; attempt < 50; attempt += 1) {
    const rows = await db.query('SELECT id FROM news WHERE slug = ? LIMIT 1', [candidate]);
    if (!rows[0] || rows[0].id === ignoreId) return candidate;
    candidate = `${base}-${attempt}`;
  }
  return `${base}-${Date.now()}`;
}

async function list(db, { page, limit, sort, q }, user) {
  const conditions = [];
  const params = [user ? user.id : 0];
  if (!isEditor(user)) conditions.push('n.is_published = 1');
  if (q) {
    conditions.push('(n.title LIKE ? OR n.body LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const orderBy = sort ? `${sort.column} ${sort.direction}` : DEFAULT_ORDER;

  const countRows = await db.query(`SELECT COUNT(*) AS total FROM v_news_feed n ${where}`, params.slice(1));
  const rows = await db.query(`${SELECT_NEWS} ${where} ORDER BY ${orderBy} LIMIT ? OFFSET ?`, [
    ...params,
    limit,
    offsetOf(page, limit),
  ]);

  return { rows: rows.map(mapNews), meta: buildMeta(countRows[0] ? countRows[0].total : 0, page, limit) };
}

async function get(db, id, user) {
  const rows = await db.query(`${SELECT_NEWS} WHERE n.id = ? LIMIT 1`, [user ? user.id : 0, id]);
  const post = mapNews(rows[0]);
  if (!post || (!post.isPublished && !isEditor(user))) throw notFound(`No news post with id ${id}.`);
  return post;
}

async function create(db, actorId, body, imageUrl) {
  const slug = await uniqueSlug(db, body.title);
  const published = body.isPublished === undefined ? true : Boolean(body.isPublished);
  const result = await db.withConnection(actorId, (tx) =>
    tx.execute(
      `INSERT INTO news (author_id, title, slug, body, image_url, is_published, published_at)
       VALUES (?, ?, ?, ?, ?, ?, ${published ? 'NOW()' : 'NULL'})`,
      [actorId, body.title, slug, body.body, imageUrl ?? null, published ? 1 : 0],
    ),
  );
  return get(db, result.insertId, { id: actorId, role: 'super_admin' });
}

async function update(db, actorId, id, body, user) {
  const rows = await db.query('SELECT id, author_id AS authorId, is_published AS isPublished FROM news WHERE id = ? LIMIT 1', [id]);
  const existing = rows[0];
  if (!existing) throw notFound(`No news post with id ${id}.`);
  if (!isEditor(user) && existing.authorId !== actorId) {
    throw forbidden('Only the author, staff or an administrator can edit this post.');
  }

  const sets = [];
  const params = [];
  if (body.title !== undefined) {
    sets.push('title = ?', 'slug = ?');
    params.push(body.title, await uniqueSlug(db, body.title, id));
  }
  if (body.body !== undefined) { sets.push('body = ?'); params.push(body.body); }
  if (body.isPublished !== undefined) {
    sets.push('is_published = ?');
    params.push(body.isPublished ? 1 : 0);
    if (body.isPublished && !existing.isPublished) sets.push('published_at = NOW()');
  }
  if (sets.length) {
    await db.withConnection(actorId, (tx) => tx.execute(`UPDATE news SET ${sets.join(', ')} WHERE id = ?`, [...params, id]));
  }
  return get(db, id, user);
}

// Used by POST /news/:id/image: the file is already stored, only the URL is saved.
async function setImage(db, actorId, id, imageUrl, user) {
  const rows = await db.query('SELECT id, author_id AS authorId FROM news WHERE id = ? LIMIT 1', [id]);
  const existing = rows[0];
  if (!existing) throw notFound(`No news post with id ${id}.`);
  if (!isEditor(user) && existing.authorId !== actorId) {
    throw forbidden('Only the author, staff or an administrator can change this image.');
  }
  await db.withConnection(actorId, (tx) => tx.execute('UPDATE news SET image_url = ? WHERE id = ?', [imageUrl, id]));
  return get(db, id, user);
}

async function remove(db, actorId, id, user) {
  const rows = await db.query('SELECT id, author_id AS authorId FROM news WHERE id = ? LIMIT 1', [id]);
  const existing = rows[0];
  if (!existing) throw notFound(`No news post with id ${id}.`);
  if (!isEditor(user) && existing.authorId !== actorId) {
    throw forbidden('Only the author, staff or an administrator can delete this post.');
  }
  await db.withConnection(actorId, (tx) => tx.execute('DELETE FROM news WHERE id = ?', [id]));
}

// ---------------------------------------------------------------------
//  Likes
// ---------------------------------------------------------------------

async function likeCount(db, newsId) {
  const rows = await db.query('SELECT COUNT(*) AS total FROM likes WHERE news_id = ?', [newsId]);
  return Number(rows[0] ? rows[0].total : 0);
}

async function assertNewsExists(db, newsId) {
  const rows = await db.query('SELECT id FROM news WHERE id = ? LIMIT 1', [newsId]);
  if (!rows[0]) throw notFound(`No news post with id ${newsId}.`);
}

// INSERT IGNORE + the primary key (user_id, news_id) make this idempotent:
// pressing like twice can never create a second row.
async function like(db, userId, newsId) {
  await assertNewsExists(db, newsId);
  await db.withConnection(userId, (tx) =>
    tx.execute('INSERT IGNORE INTO likes (user_id, news_id) VALUES (?, ?)', [userId, newsId]),
  );
  return { newsId, liked: true, likeCount: await likeCount(db, newsId) };
}

async function unlike(db, userId, newsId) {
  await assertNewsExists(db, newsId);
  await db.withConnection(userId, (tx) =>
    tx.execute('DELETE FROM likes WHERE user_id = ? AND news_id = ?', [userId, newsId]),
  );
  return { newsId, liked: false, likeCount: await likeCount(db, newsId) };
}

module.exports = { list, get, create, update, setImage, remove, like, unlike, isEditor, slugify, SORTABLE, DEFAULT_ORDER };
