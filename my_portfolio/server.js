'use strict';

require('dotenv').config();
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');
const express = require('express');
const helmet = require('helmet');
const mysql = require('mysql2/promise');
const { rateLimit } = require('express-rate-limit');
const seed = require('./lib/seed');
const { dbStore, fileStore } = require('./lib/store');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const ADMIN_EMAIL = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const ADMIN_PASSWORD = String(process.env.ADMIN_PASSWORD || '');
const SSL_ENABLED = String(process.env.TIDB_ENABLE_SSL ?? 'true').toLowerCase() !== 'false';
const TIDB_CONFIGURED = Boolean(process.env.TIDB_HOST && process.env.TIDB_USER && process.env.TIDB_DATABASE);
const IS_PROD = process.env.NODE_ENV === 'production';

const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const MAX_PDF_BYTES = 5 * 1024 * 1024;

if (!ADMIN_EMAIL || ADMIN_PASSWORD.length < 12 || /replace-with|change-me/i.test(ADMIN_PASSWORD)) {
  throw new Error('Set a real ADMIN_EMAIL and a unique ADMIN_PASSWORD of at least 12 characters in your host environment.');
}
if (!TIDB_CONFIGURED && IS_PROD) {
  throw new Error('Set TIDB_HOST, TIDB_USER, TIDB_PASSWORD and TIDB_DATABASE in your host environment.');
}

const pool = TIDB_CONFIGURED ? mysql.createPool({
  host: process.env.TIDB_HOST,
  port: Number(process.env.TIDB_PORT || 4000),
  user: process.env.TIDB_USER,
  password: process.env.TIDB_PASSWORD || '',
  database: process.env.TIDB_DATABASE,
  ssl: SSL_ENABLED ? {
    minVersion: 'TLSv1.2',
    ...(process.env.TIDB_CA_PATH ? { ca: fs.readFileSync(process.env.TIDB_CA_PATH) } : {})
  } : undefined,
  waitForConnections: true,
  connectionLimit: 8,
  maxIdle: 4,
  idleTimeout: 60000,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0,
  timezone: 'Z'
}) : null;

let store = pool ? dbStore(pool) : fileStore(DATA_DIR);

const adminSalt = crypto.randomBytes(16);
const adminHash = crypto.scryptSync(ADMIN_PASSWORD, adminSalt, 64);
const sessionCookie = 'deepak_portfolio_admin';
const sessionTtlSeconds = 12 * 60 * 60;

app.disable('x-powered-by');
app.set('trust proxy', IS_PROD ? 1 : false);
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      imgSrc: ["'self'", 'data:', 'blob:', 'https:'], fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'], connectSrc: ["'self'"],
      objectSrc: ["'none'"], baseUri: ["'self'"], frameAncestors: ["'none'"]
    }
  },
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: 'same-site' }
}));
app.use(express.json({ limit: '4mb' }));

/* ------------------------------------------------------------------ helpers */
function parseCookies(header = '') {
  const result = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) result[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return result;
}
const httpError = (status, message) => Object.assign(new Error(message), { status });

function sameOrigin(req, res, next) {
  const origin = req.get('origin');
  if (!origin) return res.status(403).json({ error: 'Request origin missing.' });
  try {
    if (new URL(origin).host !== req.get('host')) return res.status(403).json({ error: 'Cross-site request blocked.' });
  } catch { return res.status(403).json({ error: 'Invalid request origin.' }); }
  next();
}

async function adminOnly(req, res, next) {
  try {
    const token = parseCookies(req.headers.cookie)[sessionCookie];
    if (!token || !/^[a-f0-9]{64}$/.test(token)) return res.status(401).json({ error: 'Please sign in again.' });
    const digest = crypto.createHash('sha256').update(token).digest('hex');
    if (!(await store.sessions.valid(digest))) return res.status(401).json({ error: 'Your admin session has expired.' });
    req.sessionDigest = digest;
    next();
  } catch (error) { next(error); }
}

function normaliseContent(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !value.profile || !Array.isArray(value.projects)) throw httpError(400, 'Portfolio data is incomplete.');
  if (!String(value.profile.name || '').trim()) throw httpError(400, 'Your name is required.');
  const encoded = JSON.stringify(value);
  if (Buffer.byteLength(encoded, 'utf8') > 3_500_000) throw httpError(413, 'Portfolio content is too large. Remove old embedded images or use the photo uploader.');
  return encoded;
}

/** Fills in anything missing from older saved content so new features never break an existing portfolio. */
function mergeContent(stored = {}) {
  const known = seed.layout.order;
  const savedOrder = Array.isArray(stored.layout?.order) ? stored.layout.order.filter(id => known.includes(id)) : [];
  const order = [...new Set([...savedOrder, ...known])];
  return {
    ...seed, ...stored,
    profile: { ...seed.profile, ...(stored.profile || {}), photos: Array.isArray(stored.profile?.photos) ? stored.profile.photos : [], socials: Array.isArray(stored.profile?.socials) ? stored.profile.socials : [] },
    resume: { ...seed.resume, ...(stored.resume || {}) },
    gallery: Array.isArray(stored.gallery) ? stored.gallery : [],
    sports: Array.isArray(stored.sports) ? stored.sports : [],
    gallerySettings: { ...seed.gallerySettings, ...(stored.gallerySettings || {}) },
    layout: { ...seed.layout, ...(stored.layout || {}), order, hidden: { ...(stored.layout?.hidden || {}) }, navLabels: { ...(stored.layout?.navLabels || {}) }, nav: { ...seed.layout.nav, ...(stored.layout?.nav || {}) }, text: { ...(stored.layout?.text || {}) } },
    seo: { ...seed.seo, ...(stored.seo || {}) },
    contactForm: { ...seed.contactForm, ...(stored.contactForm || {}) },
    appearance: { ...seed.appearance, ...(stored.appearance || {}), sections: { ...seed.appearance.sections, ...(stored.appearance?.sections || {}) } }
  };
}

const collectMediaIds = encoded => new Set([...String(encoded).matchAll(/\/media\/(\d+)/g)].map(m => Number(m[1])));

function sniffMime(buf) {
  if (buf.length < 12) return '';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  if (buf.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  return '';
}
const safeName = (value, fallback) => String(value || fallback).replace(/[^\w.\- ()]+/g, '_').slice(0, 120) || fallback;

const bundledResume = path.join(PUBLIC_DIR, 'Deepak-Resume.pdf');

async function resumeInfo(content) {
  if (content.resume?.enabled === false) return { available: false };
  const id = Number(content.resume?.fileId);
  if (id) {
    const info = await store.media.info(id);
    if (info && info.mime === 'application/pdf') return { available: true, size: info.size, updatedAt: info.createdAt, name: safeName(content.resume.fileName || info.name, 'Resume.pdf'), source: 'upload' };
  }
  if (fs.existsSync(bundledResume)) {
    const stat = fs.statSync(bundledResume);
    return { available: true, size: stat.size, updatedAt: stat.mtime.toISOString(), name: 'Deepak-Resume.pdf', source: 'bundled' };
  }
  return { available: false };
}
async function resumeFile(content) {
  const id = Number(content.resume?.fileId);
  if (id) {
    const media = await store.media.get(id);
    if (media && media.mime === 'application/pdf') return { data: media.data, name: safeName(content.resume.fileName || media.name, 'Resume.pdf') };
  }
  if (fs.existsSync(bundledResume)) return { data: fs.readFileSync(bundledResume), name: 'Deepak-Resume.pdf' };
  return null;
}
async function currentContent() {
  const row = await store.content.get();
  return row ? { content: mergeContent(row.content), updatedAt: row.updatedAt } : null;
}

/* ------------------------------------------------------------------ public API */
app.get('/api/health', async (req, res, next) => {
  if (store.mode === 'local') return res.json({ status: 'degraded', database: 'unavailable', storage: 'local-file' });
  try { await pool.query('SELECT 1'); res.json({ status: 'ok', database: 'connected' }); }
  catch (error) { next(error); }
});

app.get('/api/content', async (req, res, next) => {
  try {
    const row = await currentContent();
    if (!row) return res.status(503).json({ error: 'Portfolio content is initializing. Reload in a few seconds.' });
    const resume = await resumeInfo(row.content);
    res.set('Cache-Control', 'no-store').json({ content: row.content, updatedAt: row.updatedAt, resume, storageMode: store.mode });
  } catch (error) { next(error); }
});

app.get('/media/:id(\\d+)', async (req, res, next) => {
  try {
    const media = await store.media.get(Number(req.params.id));
    if (!media) return res.status(404).type('text/plain').send('Not found');
    res.set({
      'Content-Type': media.mime, 'Content-Length': media.data.length,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Content-Disposition': `inline; filename="${safeName(media.name, 'file')}"`
    }).end(media.data);
  } catch (error) { next(error); }
});

async function isAdminRequest(req) {
  try {
    const token = parseCookies(req.headers.cookie)[sessionCookie];
    return Boolean(token && /^[a-f0-9]{64}$/.test(token) && await store.sessions.valid(crypto.createHash('sha256').update(token).digest('hex')));
  } catch { return false; }
}
async function sendResume(req, res, next, disposition) {
  try {
    const row = await currentContent();
    if (!row || row.content.resume?.enabled === false) return res.status(404).type('text/plain').send('Résumé is not available.');
    const file = await resumeFile(row.content);
    if (!file) return res.status(404).type('text/plain').send('Résumé is not available.');
    if (!(await isAdminRequest(req))) store.counters.inc(disposition === 'attachment' ? 'resume_downloads' : 'resume_views').catch(() => {});
    res.set({
      'Content-Type': 'application/pdf', 'Content-Length': file.data.length, 'Cache-Control': 'no-store',
      'Content-Disposition': `${disposition}; filename="${file.name}"`
    }).end(file.data);
  } catch (error) { next(error); }
}
app.get('/api/resume', (req, res, next) => sendResume(req, res, next, 'attachment'));
app.get('/api/resume/view', (req, res, next) => sendResume(req, res, next, 'inline'));

const contactLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'You have sent several messages already. Please try again later.' } });
app.post('/api/contact', sameOrigin, contactLimiter, async (req, res, next) => {
  try {
    const body = req.body || {};
    if (String(body.company || '').trim()) return res.status(201).json({ ok: true });      // honeypot: bots fill this hidden field
    const name = String(body.name || '').replace(/\s+/g, ' ').trim().slice(0, 100);
    const email = String(body.email || '').trim().slice(0, 254);
    const message = String(body.message || '').trim().slice(0, 3000);
    if (name.length < 2) throw httpError(400, 'Please enter your name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw httpError(400, 'Please enter a valid email address.');
    if (message.length < 10) throw httpError(400, 'Please write a slightly longer message (at least 10 characters).');
    const row = await currentContent();
    if (row && row.content.contactForm?.enabled === false) throw httpError(403, 'The contact form is turned off.');
    await store.messages.add({ name, email, message, ip: String(req.ip || '').slice(0, 64) });
    res.status(201).json({ ok: true });
  } catch (error) { next(error); }
});

/* ------------------------------------------------------------------ admin API */
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many sign-in attempts. Please wait 15 minutes and try again.' } });

app.post('/api/admin/login', sameOrigin, loginLimiter, async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (email !== ADMIN_EMAIL || password.length > 200) return res.status(401).json({ error: 'Email or password is incorrect.' });
    const supplied = crypto.scryptSync(password, adminSalt, 64);
    if (!crypto.timingSafeEqual(supplied, adminHash)) return res.status(401).json({ error: 'Email or password is incorrect.' });
    const token = crypto.randomBytes(32).toString('hex');
    const digest = crypto.createHash('sha256').update(token).digest('hex');
    await store.sessions.add(digest, new Date(Date.now() + sessionTtlSeconds * 1000));
    res.cookie(sessionCookie, token, { httpOnly: true, secure: IS_PROD, sameSite: 'strict', path: '/', maxAge: sessionTtlSeconds * 1000 });
    res.json({ ok: true, storageMode: store.mode });
  } catch (error) { next(error); }
});

app.get('/api/admin/session', adminOnly, (req, res) => res.json({ authenticated: true, email: ADMIN_EMAIL, storageMode: store.mode }));

app.put('/api/admin/content', sameOrigin, adminOnly, async (req, res, next) => {
  try {
    const encoded = normaliseContent(req.body?.content);
    await store.content.set(encoded);
    // Uploaded photos / résumés that are no longer used anywhere are removed after a grace period.
    store.media.prune(collectMediaIds(encoded), 30 * 60 * 1000).catch(error => console.error('Media clean-up skipped:', error.message));
    res.json({ ok: true, updatedAt: new Date().toISOString(), storageMode: store.mode });
  } catch (error) { next(error); }
});

app.post('/api/admin/media', sameOrigin, adminOnly, express.raw({ type: () => true, limit: '6mb' }), async (req, res, next) => {
  try {
    const data = req.body;
    if (!Buffer.isBuffer(data) || !data.length) throw httpError(400, 'No file received.');
    const mime = sniffMime(data);
    if (!mime) throw httpError(400, 'Only JPG, PNG, WebP images and PDF files are allowed.');
    if (mime === 'application/pdf' && data.length > MAX_PDF_BYTES) throw httpError(413, 'The PDF is larger than 5 MB. Compress it and try again.');
    if (mime !== 'application/pdf' && data.length > MAX_IMAGE_BYTES) throw httpError(413, 'The image is larger than 3 MB after resizing. Choose a smaller photo.');
    const name = safeName(req.query.name, mime === 'application/pdf' ? 'resume.pdf' : 'photo');
    const id = await store.media.put({ name, mime, data });
    res.status(201).json({ id, url: `/media/${id}`, mime, size: data.length, name });
  } catch (error) { next(error); }
});

app.get('/api/admin/stats', adminOnly, async (req, res, next) => {
  try {
    const [counters, messages, media] = await Promise.all([store.counters.all(), store.messages.counts(), store.media.stats()]);
    res.json({ resumeDownloads: counters.resume_downloads || 0, resumeViews: counters.resume_views || 0, messages, media, storageMode: store.mode });
  } catch (error) { next(error); }
});

app.get('/api/admin/messages', adminOnly, async (req, res, next) => {
  try { res.json({ messages: await store.messages.list(300) }); } catch (error) { next(error); }
});
app.patch('/api/admin/messages/:id(\\d+)', sameOrigin, adminOnly, async (req, res, next) => {
  try { await store.messages.setRead(Number(req.params.id), req.body?.read !== false); res.json({ ok: true }); } catch (error) { next(error); }
});
app.delete('/api/admin/messages/:id(\\d+)', sameOrigin, adminOnly, async (req, res, next) => {
  try { await store.messages.remove(Number(req.params.id)); res.json({ ok: true }); } catch (error) { next(error); }
});

app.post('/api/admin/logout', sameOrigin, adminOnly, async (req, res, next) => {
  try {
    await store.sessions.remove(req.sessionDigest);
    res.clearCookie(sessionCookie, { httpOnly: true, secure: IS_PROD, sameSite: 'strict', path: '/' });
    res.json({ ok: true });
  } catch (error) { next(error); }
});

/* ------------------------------------------------------------------ static site */
app.use(express.static(PUBLIC_DIR, { extensions: ['html'], maxAge: IS_PROD ? '1h' : 0 }));
app.get('/admin', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'admin.html')));
app.get('/admin.html', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'admin.html')));
app.get('*', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'index.html')));

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = Number(error.status || error.statusCode) || 500;
  if (status >= 500) console.error(error.message);
  res.status(status).json({ error: status >= 500 ? 'A server error occurred. Please try again.' : error.message });
});

/* ------------------------------------------------------------------ start-up */
function readLocalSaved() {
  try { return JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'local-content.json'), 'utf8')); } catch { return null; }
}
async function initialiseContent() {
  await store.init();
  const localSaved = store.mode === 'tidb' ? readLocalSaved() : null;   // content saved while TiDB was unreachable is carried over once
  const row = await store.content.get();
  if (!row) {
    await store.content.insert(JSON.stringify(localSaved || seed));
  } else if (store.mode === 'tidb' && isDeepStrictEqual(row.content, seed)) {
    /* untouched starter content — nothing to upgrade, merge defaults happen on read */
  }
  await store.sessions.purge();
}

async function start() {
  try {
    await initialiseContent();
  } catch (error) {
    const detail = error?.message || error?.code || String(error || 'Unknown TiDB startup error');
    if (IS_PROD) throw error;
    store = fileStore(DATA_DIR);
    await initialiseContent();
    console.error(`TiDB is unavailable; admin changes will be saved locally until the connection is restored: ${detail}`);
  }
  const host = store.mode === 'local' ? '127.0.0.1' : '0.0.0.0';
  app.listen(PORT, host, () => console.log(`Deepak portfolio ready on http://${host}:${PORT} (${store.mode === 'local' ? 'local storage' : 'TiDB'})`));
}

start().catch(error => {
  const detail = error?.message || error?.code || String(error || 'Unknown startup error');
  console.error('Could not start portfolio:', detail);
  process.exit(1);
});
