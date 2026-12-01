// Licences and certificates: what the business holds (FSSAI, GST, AYUSH, GMP, lab reports, …), when each expires,
// and the document itself. Each one's status: valid, expiring (within WARN_DAYS), expired, or no_expiry.
import { badRequest, notFound } from '../../lib/errors.js';
import * as repo from './certificates.repo.js';

const WARN_DAYS = 60;
const MAX_DOC_BYTES = 5 * 1024 * 1024;
const KINDS = { licence:'Licence', certificate:'Certificate', registration:'Registration', report:'Lab / test report', other:'Other' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const PRODUCT_ID = /^[a-z0-9][a-z0-9-]{1,39}$/;
const line = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);

function fieldError(field, message){
  const err = badRequest(message);
  err.field = field;
  return err;
}

const statusOf = c => c.daysLeft === null ? 'no_expiry' : c.daysLeft < 0 ? 'expired' : c.daysLeft <= WARN_DAYS ? 'expiring' : 'valid';
const withStatus = c => ({ ...c, status:statusOf(c) });

// a calendar day typed in the form, or null for none
function day(value, field, label){
  const v = String(value ?? '').trim();
  if (!v) return null;
  if (!DAY.test(v) || Number.isNaN(Date.parse(v))) throw fieldError(field, `${label} should be a date.`);
  return v;
}

function readCertificate(body = {}){
  const name = line(body.name, 120);
  if (name.length < 2) throw fieldError('name', 'Give it a name, like "FSSAI licence".');
  const kind = KINDS[body.kind] ? body.kind : 'other';
  const issuedOn = day(body.issuedOn, 'issuedOn', 'Issued on');
  const expiresOn = day(body.expiresOn, 'expiresOn', 'Expires on');
  if (issuedOn && expiresOn && expiresOn < issuedOn) throw fieldError('expiresOn', 'It cannot expire before it was issued.');
  const products = [...new Set((Array.isArray(body.products) ? body.products : []).map(String).filter(id => PRODUCT_ID.test(id)))].slice(0, 50);
  return {
    name, kind, number:line(body.number, 80), issuer:line(body.issuer, 160), issuedOn, expiresOn, products,
    notes:String(body.notes ?? '').trim().slice(0, 1000)
  };
}

// the file's type from its first bytes (never from what the browser claims)
function documentType(buf){
  if (buf.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  return null;
}

const EXT = { 'application/pdf':'pdf', 'image/jpeg':'jpg', 'image/png':'png' };

// a safe file name to keep: letters, numbers, spaces, dots, dashes; ending in the right extension
function documentName(raw, type){
  const base = String(raw || 'document').replace(/\.[A-Za-z0-9]{1,5}$/, '').replace(/[^\w.\- ]+/g, '').trim().slice(0, 80) || 'document';
  return `${base}.${EXT[type]}`;
}

function createCertificateService({ db }){
  const find = async id => {
    const c = UUID.test(id || '') ? await repo.getCertificate(db, id) : null;
    if (!c) throw notFound('That licence or certificate was not found.');
    return c;
  };

  return {
    WARN_DAYS,
    async list(){ return { certificates:(await repo.listCertificates(db)).map(withStatus), kinds:KINDS, warnDays:WARN_DAYS }; },
    async create(body){ return { certificate:withStatus(await repo.insertCertificate(db, readCertificate(body))) }; },
    async update(id, body){
      await find(id);
      return { certificate:withStatus(await repo.updateCertificate(db, id, readCertificate(body))) };
    },
    async remove(id){
      await find(id);
      await repo.deleteCertificate(db, id);
      return { ok:true };
    },
    async saveDocument(id, data, fileName){
      await find(id);
      if (!data?.length) throw badRequest('Choose a PDF, JPG or PNG file.');
      if (data.length > MAX_DOC_BYTES) throw badRequest('That file is too big. The largest is 5 MB.');
      const type = documentType(data);
      if (!type) throw badRequest('Upload a PDF, JPG or PNG file.');
      return { certificate:withStatus(await repo.saveDocument(db, id, { name:documentName(fileName, type), type, data })) };
    },
    async document(id){
      const doc = UUID.test(id || '') ? await repo.getDocument(db, id) : null;
      if (!doc) throw notFound('There is no document for this one yet.');
      return doc;
    },
    expiring:() => repo.countExpiring(db, WARN_DAYS)
  };
}

export { createCertificateService, documentType };
