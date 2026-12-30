// Stories (the website's blog, stories.html): every story lives in the database and is managed on the admin panel's
// Stories page: added, changed, hidden, shown and deleted there. The website has no stories of its own.
//   the article       plain text (frontend/src/utils/story-text.js turns it into the page)
//   the cover photo   an uploaded photo, or (for the stories the website started with) a photo in the website's
//                     public/assets folder. A story without a cover photo is not shown on the website.
//   photos inside     uploaded on the admin panel; each gets an address that the article text points to
import { badRequest, conflict, notFound } from '../../lib/errors.js';
import { readingMinutes } from '../../lib/shared.js';
import { imageType } from '../products/products.service.js';
import * as repo from './stories.repo.js';

const ID = /^[a-z0-9][a-z0-9-]{1,79}$/;
const PHOTO_ID = /^\d{1,15}$/;
const PRODUCT_ID = /^[a-z0-9][a-z0-9-]{1,39}$/;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const STATUSES = ['published', 'hidden'];

const tidy = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
const has = (input, key) => input[key] !== undefined;
const today = () => new Date().toISOString().slice(0, 10);

function validDate(s){
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s && d.getUTCFullYear() >= 2000 && d.getUTCFullYear() <= 2100;
}

// "Five habits for a happier liver" -> "five-habits-for-a-happier-liver"
const slugFor = title => String(title).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70).replace(/-+$/, '') || 'story';

// the start of the article, for a story card whose summary was left empty
function summaryOf(body){
  const text = tidy(String(body)
    .replace(/^\s*(#{2,3}\s.*|!\[.*|=>.*|\|.*|\^.*)$/gm, '')
    .replace(/^\s*(>|[-*•]|\d+[.)]|~|Q:|A:|\\)\s*/gm, '')
    .replace(/\*\*/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1'), 400);
  return text.length <= 200 ? text : `${text.slice(0, 200).replace(/\s+\S*$/, '')}…`;
}

// Checks the admin panel's story form. Returns { story, errors } (errors: { field: message }, or null).
// creating: a new story (every field is read); otherwise only the fields sent are checked and changed.
function checkStory(input = {}, { creating = false } = {}){
  const story = {}, errors = {};
  const take = key => creating || has(input, key);

  if (take('title')){
    story.title = tidy(input.title, 140);
    if (story.title.length < 3) errors.title = 'Enter the title of the story.';
  }
  if (take('category')){
    story.category = tidy(input.category, 40);
    if (story.category.length < 2) errors.category = 'Enter a category, like Liver & Digestion.';
  }
  if (take('body')){
    story.body = String(input.body ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, 60000);
    if (story.body.length < 40) errors.body = 'Write the article (at least a few sentences).';
  }
  if (take('excerpt')){
    story.excerpt = tidy(input.excerpt, 300);
    if (!story.excerpt && story.body) story.excerpt = summaryOf(story.body);
    if (!story.excerpt) errors.excerpt = 'Enter a short summary for the story card.';
  }
  if (take('minutes')){
    const raw = String(input.minutes ?? '').trim();
    if (raw !== '') story.minutes = Number(raw);
    else if (story.body) story.minutes = readingMinutes(story.body);
    if (story.minutes !== undefined && (!Number.isInteger(story.minutes) || story.minutes < 1 || story.minutes > 120)) errors.minutes = 'Enter the reading time in minutes (1 to 120).';
  }
  if (take('date')){
    story.date = String(input.date ?? '').trim() || today();
    if (!validDate(story.date)) errors.date = 'Choose the date to show on the story.';
  }
  if (take('status')){
    story.status = has(input, 'status') ? String(input.status) : 'published';
    if (!STATUSES.includes(story.status)) errors.status = 'Choose shown or hidden.';
  }
  if (take('productId')){
    story.productId = String(input.productId ?? '').trim();
    if (story.productId && !PRODUCT_ID.test(story.productId)) errors.productId = 'Choose a product.';
  }
  if (take('coverAlt')) story.coverAlt = tidy(input.coverAlt, 160);
  return { story, errors:Object.keys(errors).length ? errors : null };
}

function invalid(errors){
  const [field, message] = Object.entries(errors)[0];
  const err = badRequest(message); err.field = field;
  return err;
}

function checkPhoto(bytes){
  if (!bytes?.length) throw badRequest('Choose a photo.');
  if (bytes.length > MAX_IMAGE_BYTES) throw badRequest('That photo is too big. The most is 2 MB.');
  const type = imageType(bytes);
  if (!type) throw badRequest('Use a JPG, PNG or WebP photo.');
  return type;
}

// has: whether it has a cover photo (uploaded, or one of the website's own); onWebsite: whether readers can see it
const withCover = s => {
  const hasImage = s.imageVersion !== null || !!s.coverUrl;
  return { ...s, hasImage, onWebsite:s.status === 'published' && hasImage };
};

// what the website needs of a story; the list leaves out the article text
const shopView = (s, withBody) => ({
  id:s.id, title:s.title, category:s.category, excerpt:s.excerpt, minutes:s.minutes, date:s.date, productId:s.productId,
  imageVersion:s.imageVersion, coverUrl:s.coverUrl, coverAlt:s.coverAlt, updatedAt:s.updatedAt, ...(withBody ? { body:s.body } : {})
});

// changed: called with a story's id after it is added, changed or deleted (the search tools are told: modules/seo)
function createStoryService({ db, log = console, changed = async () => {} }){
  async function find(id){
    const s = ID.test(id || '') ? await repo.getStory(db, id) : null;
    if (!s) throw notFound('That story was not found.');
    return withCover(s);
  }

  // ---------- the website ----------
  // the stories readers can see, newest first (without their article text)
  async function shopList(){
    const stories = (await repo.listStories(db, { publishedOnly:true })).map(withCover).filter(s => s.onWebsite);
    return { stories:stories.map(s => shopView(s, false)) };
  }

  // one story, with its article
  async function shopStory(id){
    const s = ID.test(id || '') ? await repo.getStory(db, id) : null;
    if (!s || !withCover(s).onWebsite) throw notFound('That story was not found.');
    return shopView(s, true);
  }

  async function image(id){
    return ID.test(id || '') ? repo.getImage(db, id) : null;
  }

  async function photo(id){
    return PHOTO_ID.test(id || '') ? repo.getPhoto(db, id) : null;
  }

  // ---------- the admin panel ----------
  async function adminList(){
    return (await repo.listStories(db)).map(withCover).map(({ body, ...s }) => s);
  }

  const adminStory = find;

  // a website address from the title that no story uses yet: five-habits, five-habits-2, …
  async function freeId(title){
    const base = slugFor(title);
    for (let n = 1; n < 100; n++){
      const id = n === 1 ? base : `${base}-${n}`;
      if (ID.test(id) && !id.startsWith('cat-') && !await repo.storyExists(db, id)) return id;
    }
    throw conflict('id_taken', 'Choose a different title for this story.');
  }

  async function create(input, admin){
    const { story, errors } = checkStory(input, { creating:true });
    if (errors) throw invalid(errors);
    const id = await freeId(story.title);
    await repo.insertStory(db, { ...story, id });
    log.info(`[stories] ${id} added by ${admin.name}: ${story.title}`);
    await changed(id);
    return adminStory(id);
  }

  async function update(id, input, admin){
    const current = await find(id);
    const { story, errors } = checkStory(input);
    if (errors) throw invalid(errors);
    await repo.updateStory(db, id, story);
    if (story.status && story.status !== current.status) log.info(`[stories] ${id} ${story.status === 'hidden' ? 'hidden from' : 'shown on'} the website (${admin.name})`);
    await changed(id);
    return adminStory(id);
  }

  async function remove(id, admin){
    await find(id);
    await repo.deleteStory(db, id);
    log.info(`[stories] ${id} deleted by ${admin.name}`);
    await changed(id);
    return { ok:true };
  }

  // a new cover photo replaces the old one (an uploaded one, or the website's own)
  async function saveImage(id, bytes){
    await find(id);
    const type = checkPhoto(bytes);
    await repo.saveImage(db, id, type, bytes);
    await repo.updateStory(db, id, { coverUrl:'' });
    return adminStory(id);
  }

  async function removeImage(id){
    await find(id);
    await repo.deleteImage(db, id);
    await repo.updateStory(db, id, { coverUrl:'' });
    return adminStory(id);
  }

  // a photo for inside the article: returns its id (the website shows it at /api/stories/photos/<id>)
  async function addPhoto(id, bytes){
    await find(id);
    const type = checkPhoto(bytes);
    return { photoId:await repo.addPhoto(db, id, type, bytes) };
  }

  return { shopList, shopStory, image, photo, adminList, adminStory, create, update, remove, saveImage, removeImage, addPhoto };
}

export { createStoryService, checkStory };
