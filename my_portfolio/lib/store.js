'use strict';
/**
 * Storage layer. Two interchangeable implementations with the same API:
 *   dbStore(pool)      — TiDB / MySQL (production)
 *   fileStore(dir)     — JSON + files under ./data (local development when no database is configured)
 *
 * Everything the portfolio needs to persist lives here: the content document, admin sessions,
 * uploaded media (photos + résumé PDF), simple counters (résumé downloads) and contact messages.
 */
const fs = require('node:fs');
const path = require('node:path');

const toBuffer = value => (Buffer.isBuffer(value) ? value : Buffer.from(value || ''));
const parseJson = value => (typeof value === 'string' ? JSON.parse(value) : value);

/* ------------------------------------------------------------------ TiDB / MySQL */
function dbStore(pool) {
  return {
    mode: 'tidb',
    async init() {
      await pool.query(`CREATE TABLE IF NOT EXISTS portfolio_content (
        id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
        content JSON NOT NULL,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )`);
      await pool.query(`CREATE TABLE IF NOT EXISTS portfolio_admin_sessions (
        token_hash CHAR(64) NOT NULL PRIMARY KEY,
        expires_at DATETIME NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_admin_session_expiry (expires_at)
      )`);
      await pool.query(`CREATE TABLE IF NOT EXISTS portfolio_media (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(180) NOT NULL DEFAULT '',
        mime VARCHAR(60) NOT NULL,
        size INT UNSIGNED NOT NULL DEFAULT 0,
        data MEDIUMBLOB NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_media_created (created_at)
      )`);
      await pool.query(`CREATE TABLE IF NOT EXISTS portfolio_counters (
        name VARCHAR(60) NOT NULL PRIMARY KEY,
        value BIGINT UNSIGNED NOT NULL DEFAULT 0,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )`);
      await pool.query(`CREATE TABLE IF NOT EXISTS portfolio_messages (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        email VARCHAR(254) NOT NULL,
        message TEXT NOT NULL,
        ip VARCHAR(64) NOT NULL DEFAULT '',
        is_read BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_messages_created (created_at)
      )`);
    },
    content: {
      async get() {
        const [rows] = await pool.execute('SELECT content, updated_at FROM portfolio_content WHERE id=1');
        return rows.length ? { content: parseJson(rows[0].content), updatedAt: rows[0].updated_at } : null;
      },
      async insert(encoded) { await pool.execute('INSERT INTO portfolio_content (id, content) VALUES (1, ?)', [encoded]); },
      async set(encoded) { await pool.execute('UPDATE portfolio_content SET content=? WHERE id=1', [encoded]); }
    },
    sessions: {
      async add(digest, expires) { await pool.execute('INSERT INTO portfolio_admin_sessions (token_hash, expires_at) VALUES (?, ?)', [digest, expires]); },
      async valid(digest) {
        const [rows] = await pool.execute('SELECT token_hash FROM portfolio_admin_sessions WHERE token_hash=? AND expires_at > UTC_TIMESTAMP() LIMIT 1', [digest]);
        return rows.length > 0;
      },
      async remove(digest) { await pool.execute('DELETE FROM portfolio_admin_sessions WHERE token_hash=?', [digest]); },
      async purge() { await pool.execute('DELETE FROM portfolio_admin_sessions WHERE expires_at <= UTC_TIMESTAMP()'); }
    },
    media: {
      async put({ name, mime, data }) {
        const [result] = await pool.execute('INSERT INTO portfolio_media (name, mime, size, data) VALUES (?, ?, ?, ?)', [name, mime, data.length, data]);
        return Number(result.insertId);
      },
      async get(id) {
        const [rows] = await pool.execute('SELECT id, name, mime, size, data, created_at FROM portfolio_media WHERE id=?', [id]);
        return rows.length ? { id: Number(rows[0].id), name: rows[0].name, mime: rows[0].mime, size: rows[0].size, data: toBuffer(rows[0].data), createdAt: rows[0].created_at } : null;
      },
      async info(id) {
        const [rows] = await pool.execute('SELECT id, name, mime, size, created_at FROM portfolio_media WHERE id=?', [id]);
        return rows.length ? { id: Number(rows[0].id), name: rows[0].name, mime: rows[0].mime, size: rows[0].size, createdAt: rows[0].created_at } : null;
      },
      async prune(keep, minAgeMs) {
        const [rows] = await pool.query('SELECT id FROM portfolio_media WHERE created_at < (UTC_TIMESTAMP() - INTERVAL ? SECOND)', [Math.floor(minAgeMs / 1000)]);
        const stale = rows.map(r => Number(r.id)).filter(id => !keep.has(id));
        for (let i = 0; i < stale.length; i += 200) await pool.query('DELETE FROM portfolio_media WHERE id IN (?)', [stale.slice(i, i + 200)]);
        return stale.length;
      },
      async stats() {
        const [rows] = await pool.query('SELECT COUNT(*) AS n, COALESCE(SUM(size),0) AS bytes FROM portfolio_media');
        return { count: Number(rows[0].n), bytes: Number(rows[0].bytes) };
      }
    },
    counters: {
      async inc(name) { await pool.execute('INSERT INTO portfolio_counters (name, value) VALUES (?, 1) ON DUPLICATE KEY UPDATE value = value + 1', [name]); },
      async all() {
        const [rows] = await pool.query('SELECT name, value FROM portfolio_counters');
        return Object.fromEntries(rows.map(r => [r.name, Number(r.value)]));
      }
    },
    messages: {
      async add({ name, email, message, ip }) {
        const [result] = await pool.execute('INSERT INTO portfolio_messages (name, email, message, ip) VALUES (?, ?, ?, ?)', [name, email, message, ip]);
        return Number(result.insertId);
      },
      async list(limit = 200) {
        const [rows] = await pool.query('SELECT id, name, email, message, is_read, created_at FROM portfolio_messages ORDER BY created_at DESC, id DESC LIMIT ?', [limit]);
        return rows.map(r => ({ id: Number(r.id), name: r.name, email: r.email, message: r.message, read: Boolean(r.is_read), createdAt: r.created_at }));
      },
      async setRead(id, read) { await pool.execute('UPDATE portfolio_messages SET is_read=? WHERE id=?', [read ? 1 : 0, id]); },
      async remove(id) { await pool.execute('DELETE FROM portfolio_messages WHERE id=?', [id]); },
      async counts() {
        const [rows] = await pool.query('SELECT COUNT(*) AS total, COALESCE(SUM(is_read = FALSE),0) AS unread FROM portfolio_messages');
        return { total: Number(rows[0].total), unread: Number(rows[0].unread) };
      }
    }
  };
}

/* ------------------------------------------------------------------ local files (development fallback) */
function fileStore(dir) {
  const contentPath = path.join(dir, 'local-content.json');
  const mediaDir = path.join(dir, 'media');
  const indexPath = path.join(dir, 'media-index.json');
  const countersPath = path.join(dir, 'counters.json');
  const messagesPath = path.join(dir, 'messages.json');
  const sessions = new Map();
  const read = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } };
  const write = (file, value) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(value), 'utf8'); };
  const loadIndex = () => read(indexPath, { next: 1, items: {} });
  const loadMessages = () => read(messagesPath, { next: 1, items: [] });
  let updatedAt = null;
  return {
    mode: 'local',
    async init() { fs.mkdirSync(mediaDir, { recursive: true }); },
    content: {
      async get() { return fs.existsSync(contentPath) ? { content: read(contentPath, null), updatedAt: updatedAt || fs.statSync(contentPath).mtime.toISOString() } : null; },
      async insert(encoded) { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(contentPath, encoded, 'utf8'); updatedAt = new Date().toISOString(); },
      async set(encoded) { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(contentPath, encoded, 'utf8'); updatedAt = new Date().toISOString(); }
    },
    sessions: {
      async add(digest, expires) { sessions.set(digest, expires.getTime()); },
      async valid(digest) { const at = sessions.get(digest); if (!at || at <= Date.now()) { sessions.delete(digest); return false; } return true; },
      async remove(digest) { sessions.delete(digest); },
      async purge() { for (const [key, at] of sessions) if (at <= Date.now()) sessions.delete(key); }
    },
    media: {
      async put({ name, mime, data }) {
        const index = loadIndex(); const id = index.next++;
        fs.mkdirSync(mediaDir, { recursive: true }); fs.writeFileSync(path.join(mediaDir, `${id}.bin`), data);
        index.items[id] = { name, mime, size: data.length, createdAt: new Date().toISOString() }; write(indexPath, index);
        return id;
      },
      async get(id) {
        const meta = loadIndex().items[id]; if (!meta) return null;
        try { return { id, ...meta, data: fs.readFileSync(path.join(mediaDir, `${id}.bin`)) }; } catch { return null; }
      },
      async info(id) { const meta = loadIndex().items[id]; return meta ? { id, ...meta } : null; },
      async prune(keep, minAgeMs) {
        const index = loadIndex(); let removed = 0;
        for (const [id, meta] of Object.entries(index.items)) {
          if (keep.has(Number(id)) || Date.now() - Date.parse(meta.createdAt) < minAgeMs) continue;
          try { fs.unlinkSync(path.join(mediaDir, `${id}.bin`)); } catch { /* already gone */ }
          delete index.items[id]; removed++;
        }
        if (removed) write(indexPath, index);
        return removed;
      },
      async stats() { const items = Object.values(loadIndex().items); return { count: items.length, bytes: items.reduce((n, m) => n + (m.size || 0), 0) }; }
    },
    counters: {
      async inc(name) { const all = read(countersPath, {}); all[name] = (all[name] || 0) + 1; write(countersPath, all); },
      async all() { return read(countersPath, {}); }
    },
    messages: {
      async add({ name, email, message }) {
        const box = loadMessages(); const id = box.next++;
        box.items.unshift({ id, name, email, message, read: false, createdAt: new Date().toISOString() }); write(messagesPath, box);
        return id;
      },
      async list(limit = 200) { return loadMessages().items.slice(0, limit); },
      async setRead(id, readFlag) { const box = loadMessages(); const m = box.items.find(x => x.id === id); if (m) { m.read = Boolean(readFlag); write(messagesPath, box); } },
      async remove(id) { const box = loadMessages(); box.items = box.items.filter(x => x.id !== id); write(messagesPath, box); },
      async counts() { const items = loadMessages().items; return { total: items.length, unread: items.filter(x => !x.read).length }; }
    }
  };
}

module.exports = { dbStore, fileStore };
