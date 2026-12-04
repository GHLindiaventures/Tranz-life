// SQL for stories, their cover photos and the photos inside them. stories.slug is the story's address on the website
// (stories.html#<slug>).
const SELECT = `
  SELECT s.*, to_char(s.published_on, 'YYYY-MM-DD') AS date, i.updated_at AS image_at
  FROM stories s
  LEFT JOIN story_images i ON i.story_id = s.id`;
const ORDER = 'ORDER BY s.published_on DESC, s.id DESC';

function toStory(r){
  if (!r) return null;
  return {
    id:r.slug, title:r.title, category:r.category, excerpt:r.excerpt, body:r.body, minutes:r.minutes, date:r.date,
    status:r.status, productId:r.product_slug || '', coverUrl:r.cover_url, coverAlt:r.cover_alt,
    imageVersion:r.image_at ? new Date(r.image_at).getTime() : null,
    createdAt:r.created_at, updatedAt:r.updated_at
  };
}

// the form's names -> the table's columns (what updateStory may change)
const COLUMNS = {
  title:'title', category:'category', excerpt:'excerpt', body:'body', minutes:'minutes', date:'published_on',
  status:'status', productId:'product_slug', coverUrl:'cover_url', coverAlt:'cover_alt'
};

async function listStories(db, { publishedOnly = false } = {}){
  return (await db.query(`${SELECT} ${publishedOnly ? "WHERE s.status = 'published'" : ''} ${ORDER}`)).map(toStory);
}

async function getStory(db, slug){
  return toStory(await db.one(`${SELECT} WHERE s.slug = $1`, [slug]));
}

async function storyExists(db, slug){
  return !!await db.one('SELECT 1 FROM stories WHERE slug = $1', [slug]);
}

async function insertStory(db, s){
  await db.query(
    `INSERT INTO stories (slug, title, category, excerpt, body, minutes, published_on, status, product_slug, cover_alt)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [s.id, s.title, s.category, s.excerpt ?? '', s.body ?? '', s.minutes ?? 4, s.date, s.status ?? 'published', s.productId || null, s.coverAlt ?? '']);
}

// changes only the fields given (names as in COLUMNS)
async function updateStory(db, slug, fields){
  const keys = Object.keys(fields).filter(k => COLUMNS[k] && fields[k] !== undefined);
  if (!keys.length) return;
  const sets = keys.map((k, i) => `${COLUMNS[k]} = $${i + 2}`);
  const values = keys.map(k => k === 'productId' ? fields[k] || null : fields[k]);
  await db.query(`UPDATE stories SET ${sets.join(', ')}, updated_at = now() WHERE slug = $1`, [slug, ...values]);
}

async function deleteStory(db, slug){
  await db.query('DELETE FROM stories WHERE slug = $1', [slug]);
}

// ---------- the cover photo ----------
async function saveImage(db, slug, contentType, bytes){
  await db.query(
    `INSERT INTO story_images (story_id, content_type, data)
     SELECT id, $2, $3 FROM stories WHERE slug = $1
     ON CONFLICT (story_id) DO UPDATE SET content_type = EXCLUDED.content_type, data = EXCLUDED.data, updated_at = now()`,
    [slug, contentType, bytes]);
}

async function getImage(db, slug){
  const row = await db.one(
    'SELECT i.content_type, i.data FROM story_images i JOIN stories s ON s.id = i.story_id WHERE s.slug = $1', [slug]);
  return row && { contentType:row.content_type, data:Buffer.from(row.data) };
}

async function deleteImage(db, slug){
  await db.query('DELETE FROM story_images i USING stories s WHERE i.story_id = s.id AND s.slug = $1', [slug]);
}

// ---------- photos inside an article ----------
async function addPhoto(db, slug, contentType, bytes){
  const row = await db.one(
    `INSERT INTO story_photos (story_id, content_type, data)
     SELECT id, $2, $3 FROM stories WHERE slug = $1
     RETURNING id`,
    [slug, contentType, bytes]);
  return row && String(row.id);
}

async function getPhoto(db, id){
  const row = await db.one('SELECT content_type, data FROM story_photos WHERE id = $1', [id]);
  return row && { contentType:row.content_type, data:Buffer.from(row.data) };
}

export {
  listStories, getStory, storyExists, insertStory, updateStory, deleteStory,
  saveImage, getImage, deleteImage, addPhoto, getPhoto
};
