// Back office of the portfolio: serves the editable content (/api/content) and the
// admin page (/admin/). Node only, no dependency. Runs behind Nginx on the VPS.
//
//   node admin-server.mjs          start the server
//   node admin-server.mjs hash     read a password on stdin, print its hash
//
// Environment (see /etc/portfolio-admin/env):
//   ADMIN_PASSWORD_HASH  scrypt$<salt>$<hash>, written by set-password.sh
//   CONTENT_FILE         current content   (default /var/lib/portfolio/content.json)
//   HISTORY_DIR          previous versions (default /var/lib/portfolio/history)
//   DEFAULT_FILE         content shipped with the site, used until the first save
//   PORT / HOST          127.0.0.1:8787
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const CONTENT_FILE = process.env.CONTENT_FILE || '/var/lib/portfolio/content.json';
const HISTORY_DIR = process.env.HISTORY_DIR || '/var/lib/portfolio/history';
const DEFAULT_FILE = process.env.DEFAULT_FILE || path.join(here, 'content.default.json');
const PORT = Number(process.env.PORT || 8787), HOST = process.env.HOST || '127.0.0.1';
const SESSION_HOURS = 8, HISTORY_KEEP = 30, MAX_BODY = 256 * 1024;

// ---------- password ----------
const scrypt = (password, salt) => new Promise((resolve, reject) =>
  crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (error, key) => error ? reject(error) : resolve(key)));

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  return `scrypt$${salt.toString('base64')}$${(await scrypt(password, salt)).toString('base64')}`;
}

async function checkPassword(password, stored) {
  const [scheme, salt, hash] = String(stored || '').split('$');
  if (scheme !== 'scrypt' || !salt || !hash || typeof password !== 'string' || password.length > 200) return false;
  const expected = Buffer.from(hash, 'base64'), actual = await scrypt(password, Buffer.from(salt, 'base64'));
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

if (process.argv[2] === 'hash') {
  let input = '';
  for await (const chunk of process.stdin) input += chunk;
  const password = input.replace(/\r?\n$/, '');
  if (password.length < 12) { console.error('Mot de passe trop court (12 caractères minimum).'); process.exit(1); }
  console.log(await hashPassword(password));
  process.exit(0);
}

// ---------- content validation ----------
// Only known fields are kept, with length limits; slugs, numbers and colours of the
// projects come from the site and cannot be changed here.
const clean = (value, max) => String(value ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
const both = (field, max) => ({ fr: clean(field?.fr, max), en: clean(field?.en, max) });
const list = (items, max, count) => (Array.isArray(items) ? items : []).map(item => clean(item, max)).filter(Boolean).slice(0, count);

function validate(input, reference) {
  if (!input || typeof input !== 'object') throw new Error('Contenu illisible.');
  const contact = reference.contact.map(base => {
    const item = (input.contact || []).find(entry => entry?.id === base.id) || base;
    const href = clean(item.href, 300);
    if (!/^(https:\/\/|mailto:)[^\s<>"]+$/i.test(href)) throw new Error(`Lien invalide pour ${base.name} : il doit commencer par https:// ou mailto:`);
    return { id: base.id, name: clean(item.name, 40) || base.name, label: clean(item.label, 120) || base.label, href };
  });
  const presentation = (Array.isArray(input.presentation) ? input.presentation : []).map(item => both(item, 1500)).filter(item => item.fr).slice(0, 12);
  if (!presentation.length) throw new Error('La présentation doit garder au moins un paragraphe.');
  const projects = reference.projects.map(base => {
    const item = (input.projects || []).find(entry => entry?.slug === base.slug) || base;
    const description = both(item.description, 400);
    if (!description.fr) throw new Error(`La description de ${base.title} est vide.`);
    return { slug: base.slug, title: clean(item.title, 40) || base.title, number: base.number, color: base.color,
      description, skills: { fr: list(item.skills?.fr, 40, 8), en: list(item.skills?.en, 40, 8) } };
  });
  const facts = (Array.isArray(input.facts) ? input.facts : []).map(item => both(item, 300)).filter(item => item.fr).slice(0, 60);
  return { version: 1, contact, presentation, projects, facts };
}

// ---------- storage ----------
const readJson = async file => JSON.parse(await fs.readFile(file, 'utf8'));
const defaults = await readJson(DEFAULT_FILE);
async function currentContent() {
  try {
    const saved = await readJson(CONTENT_FILE);
    saved.projects = defaults.projects.map(base => {
      const item = (saved.projects || []).find(p => p.slug === base.slug || (base.slug === 'mlj-studio' && p.slug === 'nokturne-studio'));
      return item ? { ...base, ...item, slug: base.slug, number: base.number, color: base.color, title: item.slug === 'nokturne-studio' ? base.title : item.title } : base;
    });
    return saved;
  } catch { return defaults; }
}
async function saveContent(content) {
  await fs.mkdir(HISTORY_DIR, { recursive: true });
  try { await fs.copyFile(CONTENT_FILE, path.join(HISTORY_DIR, `content-${new Date().toISOString().replace(/[:.]/g, '-')}.json`)); } catch {}
  const temporary = CONTENT_FILE + '.tmp';
  await fs.writeFile(temporary, JSON.stringify(content, null, 2) + '\n', { mode: 0o640 });
  await fs.rename(temporary, CONTENT_FILE);
  const old = (await fs.readdir(HISTORY_DIR)).filter(name => name.endsWith('.json')).sort().slice(0, -HISTORY_KEEP);
  await Promise.all(old.map(name => fs.unlink(path.join(HISTORY_DIR, name)).catch(() => {})));
}
async function historyList() {
  try { return (await fs.readdir(HISTORY_DIR)).filter(name => /^content-[\w-]+\.json$/.test(name)).sort().reverse(); } catch { return []; }
}

// ---------- sessions and login limits ----------
const sessions = new Map(), failures = new Map();
const newSession = () => { const token = crypto.randomBytes(32).toString('hex'); sessions.set(token, Date.now() + SESSION_HOURS * 3600e3); return token; };
function sessionOf(request) {
  const token = /(?:^|;\s*)pa_session=([a-f0-9]{64})/.exec(request.headers.cookie || '')?.[1];
  const expires = token && sessions.get(token);
  if (!expires || expires < Date.now()) { if (token) sessions.delete(token); return null; }
  return token;
}
const clientIp = request => request.headers['x-real-ip'] || request.socket.remoteAddress || '?';
function blocked(ip) {
  const entry = failures.get(ip);
  if (entry && entry.until < Date.now()) { failures.delete(ip); return false; }
  return !!entry && entry.count >= 5;
}
function failed(ip) {
  const entry = failures.get(ip) || { count: 0, until: 0 };
  entry.count++; entry.until = Date.now() + 15 * 60e3; failures.set(ip, entry);
}

// ---------- HTTP ----------
const security = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
};
const adminHeaders = {
  ...security,
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Frame-Options': 'DENY',
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",
};
function send(response, status, body, headers = {}) {
  const json = typeof body !== 'string' && !Buffer.isBuffer(body);
  response.writeHead(status, { ...security, 'Content-Type': json ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8', ...headers });
  response.end(json ? JSON.stringify(body) : body);
}
async function readBody(request) {
  let size = 0; const chunks = [];
  for await (const chunk of request) { size += chunk.length; if (size > MAX_BODY) throw Object.assign(new Error('Contenu trop volumineux.'), { status: 413 }); chunks.push(chunk); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { throw Object.assign(new Error('Requête illisible.'), { status: 400 }); }
}
// Admin writes need the session cookie (SameSite=Strict) and a custom header that a
// form on another site cannot send.
function requireAdmin(request, response) {
  if (!sessionOf(request)) { send(response, 401, { error: 'Session expirée, reconnecte-toi.' }); return false; }
  if (request.method !== 'GET' && request.headers['x-portfolio-admin'] !== '1') { send(response, 403, { error: 'Requête refusée.' }); return false; }
  return true;
}
const cookie = (value, maxAge) => `pa_session=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;

const pages = {
  '/admin/': ['admin.html', 'text/html; charset=utf-8'],
  '/admin/admin.js': ['admin.js', 'text/javascript; charset=utf-8'],
};

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost'), route = `${request.method} ${url.pathname}`;
  try {
    if (route === 'GET /api/content') {
      const body = JSON.stringify(await currentContent());
      const etag = '"' + crypto.createHash('sha1').update(body).digest('hex') + '"';
      if (request.headers['if-none-match'] === etag) { response.writeHead(304, { ETag: etag }); return response.end(); }
      return send(response, 200, body, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache', ETag: etag });
    }
    if (request.method === 'GET' && pages[url.pathname]) {
      const [file, type] = pages[url.pathname];
      response.writeHead(200, { ...adminHeaders, 'Content-Type': type });
      return response.end(await fs.readFile(path.join(here, file)));
    }
    if (route === 'POST /api/admin/login') {
      const ip = clientIp(request);
      if (!process.env.ADMIN_PASSWORD_HASH) return send(response, 503, { error: 'Mot de passe non configuré sur le serveur.' });
      if (blocked(ip)) return send(response, 429, { error: 'Trop d’essais. Réessaie dans 15 minutes.' });
      const { password } = await readBody(request);
      if (!(await checkPassword(password, process.env.ADMIN_PASSWORD_HASH))) { failed(ip); return send(response, 401, { error: 'Mot de passe incorrect.' }); }
      failures.delete(ip);
      return send(response, 200, { ok: true }, { 'Set-Cookie': cookie(newSession(), SESSION_HOURS * 3600), 'Cache-Control': 'no-store' });
    }
    if (route === 'POST /api/admin/logout') {
      const token = sessionOf(request); if (token) sessions.delete(token);
      return send(response, 200, { ok: true }, { 'Set-Cookie': cookie('', 0) });
    }
    if (route === 'GET /api/admin/session') return sessionOf(request) ? send(response, 200, { ok: true }, { 'Cache-Control': 'no-store' }) : send(response, 401, { error: 'Non connecté.' });
    if (route === 'PUT /api/admin/content') {
      if (!requireAdmin(request, response)) return;
      const content = validate(await readBody(request), defaults);
      await saveContent(content);
      return send(response, 200, { ok: true, content }, { 'Cache-Control': 'no-store' });
    }
    if (route === 'GET /api/admin/history') {
      if (!requireAdmin(request, response)) return;
      return send(response, 200, { versions: await historyList() }, { 'Cache-Control': 'no-store' });
    }
    if (route === 'POST /api/admin/restore') {
      if (!requireAdmin(request, response)) return;
      const { version } = await readBody(request);
      if (!(await historyList()).includes(version)) return send(response, 404, { error: 'Version introuvable.' });
      const content = validate(await readJson(path.join(HISTORY_DIR, version)), defaults);
      await saveContent(content);
      return send(response, 200, { ok: true, content }, { 'Cache-Control': 'no-store' });
    }
    send(response, 404, { error: 'Introuvable.' });
  } catch (error) {
    send(response, error.status || 400, { error: error.message || 'Erreur.' });
  }
});
server.listen(PORT, HOST, () => console.log(`Back-office prêt sur http://${HOST}:${PORT}`));
