// HomeJury server - zero-framework Node.js (http + node:sqlite).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { promisify } from 'node:util';

if (fs.existsSync('.env') && process.env.SKIP_DOTENV !== '1') process.loadEnvFile('.env');

const { db, PLANS, publicUser, trialsThisMonth, UPLOAD_DIR } = await import('./lib/db.js');
const { runJury, runSimulator, crossExamine, aiEnabled } = await import('./lib/jury.js');
const billing = await import('./lib/billing.js');

const PORT = Number(process.env.PORT || 3000);
const APP_URL = (process.env.APP_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : `http://localhost:${PORT}`)).replace(/\/$/, '');
const PUBLIC = path.resolve(import.meta.dirname, 'public');
const DEMO_BILLING = !billing.billingLive() && process.env.DEMO_BILLING !== 'false';
const scrypt = promisify(crypto.scrypt);

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.json': 'application/json', '.txt': 'text/plain' };

function send(res, status, body, headers = {}) {
  const isObj = typeof body === 'object' && !Buffer.isBuffer(body);
  res.writeHead(status, { 'Content-Type': isObj ? 'application/json' : 'text/plain', 'Cache-Control': 'no-store', ...SEC_HEADERS, ...headers });
  res.end(isObj ? JSON.stringify(body) : body);
}
const SEC_HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'SAMEORIGIN' };

function serveFile(res, file, cache = 'no-cache', isHead = false) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'Not found');
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': cache, ...SEC_HEADERS });
    if (isHead) return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

function readBody(req, limit = 25 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { reject(Object.assign(new Error('Payload too large'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}
async function json(req, limit) {
  const raw = await readBody(req, limit);
  try { return raw ? JSON.parse(raw) : {}; } catch { throw Object.assign(new Error('Invalid JSON'), { status: 400 }); }
}

function cookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    try {
      const k = decodeURIComponent(part.slice(0, idx).trim());
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      if (k) out[k] = v;
    } catch { /* ignore malformed cookies */ }
  }
  return out;
}

const SESSION_SECRET = () => process.env.SESSION_SECRET || process.env.GOOGLE_CLIENT_SECRET || process.env.GEMINI_API_KEY || 'homejury-dev-secret';

function signSession(u, token) {
  const payload = Buffer.from(JSON.stringify({
    t: token, id: u.id, email: u.email, contactEmail: u.contact_email || '', username: u.username || '', name: u.name, brokerage: u.brokerage || '', plan: u.plan || 'free',
    exp: Date.now() + 30 * 86400 * 1000,
  })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySignedSession(cookieVal) {
  if (!cookieVal || !cookieVal.includes('.')) return null;
  const [payload, sig] = cookieVal.split('.');
  const expected = crypto.createHmac('sha256', SESSION_SECRET()).update(payload).digest('base64url');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data?.exp || Date.now() > data.exp) return null;
    return data;
  } catch { return null; }
}

const revokedTokens = new Set();

function currentUser(req) {
  const raw = cookies(req).hj_session;
  if (!raw) return null;
  const signed = verifySignedSession(raw);
  const token = signed ? signed.t : raw;
  if (revokedTokens.has(token)) return null;
  const row = db.prepare(`SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > datetime('now')`).get(token);
  if (row) return row;
  // Serverless / multi-instance fallback (e.g. Vercel /tmp cold start): restore user from verified HMAC cookie
  if (!signed) return null;
  let u = db.prepare('SELECT * FROM users WHERE email = ?').get(signed.email);
  if (u && !process.env.VERCEL) return null; // locally, missing session row means logged out
  if (!u) {
    const r = db.prepare('INSERT INTO users (email, username, name, brokerage, contact_email, password_hash, plan) VALUES (?,?,?,?,?,?,?)')
      .run(signed.email, signed.username || null, signed.name || 'Agent', signed.brokerage || '', signed.contactEmail || '', 'oauth_restored', signed.plan || 'free');
    u = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(r.lastInsertRowid));
  }
  db.prepare(`INSERT OR IGNORE INTO sessions (token, user_id, expires_at) VALUES (?, ?, datetime('now', '+30 days'))`).run(token, u.id);
  return u;
}

function refreshSession(req, res, userId) {
  const raw = cookies(req).hj_session;
  const signed = verifySignedSession(raw);
  const token = signed ? signed.t : crypto.randomBytes(32).toString('base64url');
  db.prepare(`INSERT OR IGNORE INTO sessions (token, user_id, expires_at) VALUES (?, ?, datetime('now', '+30 days'))`).run(token, userId);
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  res.setHeader('Set-Cookie', sessionCookie(signSession(u, token), 30 * 86400));
  return u;
}

function sessionCookie(token, maxAge) {
  const secure = APP_URL.startsWith('https') || process.env.VERCEL ? '; Secure' : '';
  return `hj_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(pw, salt, 64);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}
async function checkPassword(pw, stored) {
  const [salt, hex] = stored.split(':');
  const key = await scrypt(pw, Buffer.from(salt, 'hex'), 64);
  return crypto.timingSafeEqual(key, Buffer.from(hex, 'hex'));
}

// tiny in-memory rate limiter
const hits = new Map();
function limited(key, max, windowMs) {
  const now = Date.now();
  const arr = (hits.get(key) || []).filter(t => now - t < windowMs);
  arr.push(now); hits.set(key, arr);
  return arr.length > max;
}
const ip = req => (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

const fail = (status, message) => Object.assign(new Error(message), { status });

// ---------------------------------------------------------------------------
// listing validation
// ---------------------------------------------------------------------------
const CURRENCIES = ['USD', 'GBP', 'EUR', 'CAD', 'AUD', 'AED', 'NZD', 'SGD', 'INR', 'ZAR', 'PKR', 'SAR'];
function cleanListing(b) {
  const s = (v, n = 200) => String(v ?? '').trim().slice(0, n);
  const num = v => { const n = Number(String(v ?? '').replace(/[^\d.]/g, '')); return Number.isFinite(n) ? n : 0; };
  const l = {
    address: s(b.address), market: s(b.market, 120), propertyType: s(b.propertyType, 60) || 'House',
    price: num(b.price), currency: CURRENCIES.includes(b.currency) ? b.currency : 'USD',
    beds: num(b.beds), baths: num(b.baths), size: num(b.size), sizeUnit: b.sizeUnit === 'sqm' ? 'sqm' : 'sqft',
    yearBuilt: num(b.yearBuilt) || null, monthlyFees: num(b.monthlyFees) || 0,
    comps: s(b.comps, 600), description: s(b.description, 4000),
  };
  if (!l.address) throw fail(400, 'Address is required');
  if (!l.market) throw fail(400, 'Market (city, country) is required');
  if (l.price <= 0) throw fail(400, 'Asking price is required');
  return l;
}

function decodePhotos(list = []) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 8).map(d => {
    const m = /^data:(image\/(jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(d));
    if (!m) return null;
    return { mime: m[1], base64: m[3], ext: m[2] === 'jpeg' ? 'jpg' : m[2] };
  }).filter(Boolean);
}

// ---------------------------------------------------------------------------
// trial persistence
// ---------------------------------------------------------------------------
function rowToTrial(row, { includeOwner = false } = {}) {
  const t = {
    id: row.id, shareId: row.share_id, address: row.address, price: row.price,
    listing: JSON.parse(row.listing), verdict: JSON.parse(row.verdict),
    photos: Array.from({ length: row.photos }, (_, i) => photoUrl(row, i)),
    engine: row.engine, createdAt: row.created_at,
  };
  if (includeOwner) t.userId = row.user_id;
  return t;
}
function photoUrl(row, i) {
  if (row.user_id === null && row.share_id === 'demo') return `/img/demo/${DEMO_PHOTOS[i]}`;
  return `/api/trials-photo/${row.id}/${i + 1}`;
}

async function createTrial(userId, listing, photos) {
  const { engine, verdict } = await runJury(listing, photos);
  const id = crypto.randomUUID();
  const shareId = crypto.randomBytes(6).toString('base64url');
  const photosData = photos.map(p => `data:${p.mime};base64,${p.base64}`);
  if (photos.length) {
    const dir = path.join(UPLOAD_DIR, id);
    fs.mkdirSync(dir, { recursive: true });
    photos.forEach((p, i) => fs.writeFileSync(path.join(dir, `${i + 1}.${p.ext}`), Buffer.from(p.base64, 'base64')));
  }
  db.prepare(`INSERT INTO trials (id, user_id, share_id, address, price, listing, verdict, photos, photos_data, engine) VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .run(id, userId, shareId, listing.address, listing.price, JSON.stringify(listing), JSON.stringify(verdict), photos.length, JSON.stringify(photosData), engine);
  return db.prepare('SELECT * FROM trials WHERE id = ?').get(id);
}

// demo report (public sample at /r/demo)
const DEMO_PHOTOS = fs.existsSync(path.join(PUBLIC, 'img', 'demo'))
  ? fs.readdirSync(path.join(PUBLIC, 'img', 'demo')).filter(f => /\.(jpe?g|png|webp|svg)$/i.test(f)).sort((a, b) => order(a) - order(b))
  : [];
function order(f) { const i = ['exterior', 'kitchen', 'living', 'bedroom', 'backyard'].findIndex(k => f.startsWith(k)); return i < 0 ? 99 : i; }

async function ensureDemo() {
  const existing = db.prepare(`SELECT id, photos FROM trials WHERE share_id = 'demo'`).get();
  if (existing && existing.photos === DEMO_PHOTOS.length) return;
  if (existing) db.prepare(`DELETE FROM trials WHERE id = ?`).run(existing.id);
  const listing = {
    address: '42 Maple Ridge Drive, Naperville, IL', market: 'Naperville, Illinois, USA', propertyType: 'Detached house',
    price: 649000, currency: 'USD', beds: 4, baths: 2.5, size: 2650, sizeUnit: 'sqft', yearBuilt: 1994, monthlyFees: 45,
    comps: 'Similar 4-bed homes nearby sold for $605k, $618k and $640k in the last 6 months',
    description: 'Welcome home! Spacious 4 bed, 2.5 bath two-storey on a quiet street within an award-winning school district. Updated kitchen with a new quartz island, bright open-plan living room, two-car garage and a huge backyard with deck and mature trees. Some original finishes upstairs ready for your personal touch. Walk to parks and the elementary school.',
  };
  // demo is always generated by the simulator so it is stable and free
  const { verdict } = runSimulator(listing, DEMO_PHOTOS.length);
  db.prepare(`INSERT INTO trials (id, user_id, share_id, address, price, listing, verdict, photos, engine) VALUES (?,?,?,?,?,?,?,?,?)`)
    .run(crypto.randomUUID(), null, 'demo', listing.address, listing.price, JSON.stringify(listing), JSON.stringify(verdict), DEMO_PHOTOS.length, 'simulator');
}

// ---------------------------------------------------------------------------
// router
// ---------------------------------------------------------------------------
const routes = [];
const route = (method, pattern, handler) => routes.push({ method, re: new RegExp(`^${pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)')}$`), handler });

route('GET', '/api/config', () => ({
  aiEnabled: aiEnabled(), billingLive: billing.billingLive(), demoBilling: DEMO_BILLING,
  googleAuthEnabled: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
  plans: Object.entries(PLANS).map(([id, p]) => ({ id, ...p })),
}));

route('POST', '/api/auth/signup', async (req, res) => {
  if (limited(`signup:${ip(req)}`, 10, 3600e3)) throw fail(429, 'Too many sign-ups, try again later');
  const b = await json(req, 10e3);
  const first = String(b.firstName || '').trim();
  const last = String(b.lastName || '').trim();
  const name = (first || last ? `${first} ${last}`.trim() : String(b.name || '').trim()).slice(0, 80);
  const rawUser = String(b.username || '').trim().toLowerCase();
  const username = rawUser ? rawUser.replace(/[^a-z0-9_]/g, '') : '';
  let email = String(b.email || '').trim().toLowerCase();
  const password = String(b.password || '');

  if (!name) throw fail(400, 'Enter your first and last name');
  if (rawUser) {
    if (username.length < 3 || username.length > 24 || username !== rawUser) throw fail(400, 'Username must be 3-24 letters, numbers, or _');
    if (db.prepare('SELECT 1 FROM users WHERE lower(username) = ?').get(username)) throw fail(409, 'That username is already taken — pick another one');
    if (!email) email = `${username}@user.homejury`;
  } else {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw fail(400, 'Enter a valid email or username');
  }
  if (password.length < 6) throw fail(400, 'Password must be at least 6 characters');
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) throw fail(409, 'An account already exists — log in instead');

  const hash = await hashPassword(password);
  const r = db.prepare('INSERT INTO users (email, username, name, brokerage, password_hash) VALUES (?,?,?,?,?)')
    .run(email, username || null, name, String(b.brokerage || '').trim().slice(0, 120), hash);
  return startSession(res, Number(r.lastInsertRowid));
});

route('POST', '/api/auth/login', async (req, res) => {
  if (limited(`login:${ip(req)}`, 20, 900e3)) throw fail(429, 'Too many attempts, wait a few minutes');
  const b = await json(req, 10e3);
  const ident = String(b.username || b.email || b.identifier || '').trim().toLowerCase();
  const u = db.prepare('SELECT * FROM users WHERE lower(username) = ? OR email = ?').get(ident, ident);
  if (!u || !(await checkPassword(String(b.password || ''), u.password_hash))) throw fail(401, 'Wrong username or password');
  return startSession(res, u.id);
});

function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  db.prepare(`INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, datetime('now', '+30 days'))`).run(token, userId);
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  res.setHeader('Set-Cookie', sessionCookie(signSession(u, token), 30 * 86400));
  return { user: publicUser(u) };
}

function reqOrigin(req) {
  if (!req.headers.host) return APP_URL;
  const proto = String(req.headers['x-forwarded-proto'] || (APP_URL.startsWith('https') ? 'https' : 'http')).split(',')[0].trim();
  return `${proto}://${req.headers.host}`;
}

route('GET', '/api/auth/google', (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId || !process.env.GOOGLE_CLIENT_SECRET) return { redirect: '/app?google_err=' + encodeURIComponent('Google Sign-In is not configured yet') };
  const origin = reqOrigin(req);
  const state = crypto.randomBytes(16).toString('hex');
  const secure = origin.startsWith('https') ? '; Secure' : '';
  res.setHeader('Set-Cookie', `hj_oauth_state=${state}; HttpOnly; Path=/; SameSite=Lax; Max-Age=600${secure}`);
  const qs = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${origin}/api/auth/google/callback`,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });
  return { redirect: `https://accounts.google.com/o/oauth2/v2/auth?${qs}` };
});

route('GET', '/api/auth/google/callback', async (req, res) => {
  const url = new URL(req.url, APP_URL);
  const oauthErr = url.searchParams.get('error');
  if (oauthErr) return { redirect: '/app?google_err=' + encodeURIComponent(`Google Sign-In cancelled (${oauthErr})`) };
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const savedState = cookies(req).hj_oauth_state;
  if (!code || !state || state !== savedState) return { redirect: '/app?google_err=' + encodeURIComponent('Google Sign-In session expired — please try again') };
  const origin = reqOrigin(req);
  const tokRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri: `${origin}/api/auth/google/callback`,
      grant_type: 'authorization_code',
    }),
  });
  const tok = await tokRes.json();
  if (!tok.access_token) return { redirect: '/app?google_err=' + encodeURIComponent('Google authentication failed — check redirect URI') };
  const infoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${tok.access_token}` },
  });
  const info = await infoRes.json();
  const email = String(info.email || '').trim().toLowerCase();
  const name = String(info.name || email.split('@')[0] || 'Agent').slice(0, 80);
  if (!email) throw fail(401, 'Google account has no email');

  let user = db.prepare('SELECT * FROM users WHERE email = ? OR google_id = ?').get(email, info.sub || '');
  if (!user) {
    const r = db.prepare('INSERT INTO users (email, name, brokerage, password_hash, google_id) VALUES (?,?,?,?,?)')
      .run(email, name, '', 'google_oauth', info.sub || null);
    user = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(r.lastInsertRowid));
  } else if (!user.google_id && info.sub) {
    db.prepare('UPDATE users SET google_id = ? WHERE id = ?').run(info.sub, user.id);
  }
  startSession(res, user.id);
  return { redirect: '/app?google=1' };
});

route('POST', '/api/auth/logout', (req, res) => {
  const raw = cookies(req).hj_session;
  const signed = verifySignedSession(raw);
  const token = signed ? signed.t : raw;
  if (token) {
    revokedTokens.add(token);
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  }
  res.setHeader('Set-Cookie', sessionCookie('', 0));
  return { ok: true };
});

route('GET', '/api/me', (req) => ({ user: publicUser(currentUser(req)) }));

route('POST', '/api/me', async (req, res) => {
  const u = requireUser(req);
  const b = await json(req, 10e3);
  const rawContact = String(b.contactEmail ?? u.contact_email ?? '').trim().toLowerCase();
  const contactEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawContact) ? rawContact : '';
  db.prepare('UPDATE users SET name = ?, brokerage = ?, contact_email = ? WHERE id = ?')
    .run(String(b.name || u.name).slice(0, 80), String(b.brokerage ?? u.brokerage).slice(0, 120), contactEmail, u.id);
  const updated = refreshSession(req, res, u.id);
  return { user: publicUser(updated) };
});

function requireUser(req) {
  const u = currentUser(req);
  if (!u) throw fail(401, 'Please log in');
  return u;
}

route('POST', '/api/trials', async (req) => {
  const u = requireUser(req);
  const plan = PLANS[u.plan] || PLANS.free;
  if (trialsThisMonth(u.id) >= plan.trialsPerMonth) throw fail(402, `You've used all ${plan.trialsPerMonth} trials on the ${plan.name} plan this month. Upgrade to keep going.`);
  if (limited(`trial:${u.id}`, 6, 60e3)) throw fail(429, 'Slow down — one trial at a time');
  const b = await json(req);
  const listing = cleanListing(b.listing || {});
  const photos = decodePhotos(b.photos);
  const row = await createTrial(u.id, listing, photos);
  return { trial: rowToTrial(row), user: publicUser(u) };
});

route('GET', '/api/trials', (req) => {
  const u = requireUser(req);
  const rows = db.prepare('SELECT id, share_id, address, price, listing, verdict, created_at FROM trials WHERE user_id = ? ORDER BY created_at DESC LIMIT 200').all(u.id);
  return {
    trials: rows.map(r => {
      const v = JSON.parse(r.verdict); const l = JSON.parse(r.listing);
      return { id: r.id, shareId: r.share_id, address: r.address, price: r.price, currency: l.currency, appeal: v.appeal_score, priceVerdict: v.price_verdict, stats: v.stats, createdAt: r.created_at };
    }),
  };
});

function ownedTrial(req, id) {
  const u = requireUser(req);
  const row = db.prepare('SELECT * FROM trials WHERE id = ? AND user_id = ?').get(id, u.id);
  if (!row) throw fail(404, 'Trial not found');
  return { u, row };
}

route('POST', '/api/trials/restore', async (req) => {
  const u = requireUser(req);
  const b = await json(req);
  const list = Array.isArray(b.trials) ? b.trials.slice(0, 25) : [];
  let restored = 0;
  const stmt = db.prepare(
    `INSERT OR IGNORE INTO trials (id, user_id, share_id, address, price, listing, verdict, photos, photos_data, engine, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`
  );
  for (const t of list) {
    if (!t?.id || !t?.shareId || !t?.address || !t?.listing || !t?.verdict) continue;
    const inlinePhotos = Array.isArray(t.photosData) ? t.photosData.filter(d => /^data:image\/(jpeg|png|webp);base64,/.test(String(d))).slice(0, 8) : [];
    const count = Number.isFinite(t.photoCount) ? t.photoCount : inlinePhotos.length;
    const r = stmt.run(
      String(t.id).slice(0, 80), u.id, String(t.shareId).slice(0, 40), String(t.address).slice(0, 200),
      Number(t.price) || 0, JSON.stringify(t.listing), JSON.stringify(t.verdict),
      count, JSON.stringify(inlinePhotos), t.engine === 'gemini' ? 'gemini' : 'simulator',
      String(t.createdAt || new Date().toISOString().replace('T', ' ').slice(0, 19))
    );
    if (r.changes > 0) restored++;
  }
  return { restored };
});

route('GET', '/api/trials/:id', (req, res, p) => {
  const { row } = ownedTrial(req, p.id);
  const exams = db.prepare('SELECT juror, question, answer, created_at FROM cross_exams WHERE trial_id = ? ORDER BY id').all(row.id);
  return { trial: { ...rowToTrial(row), crossExams: exams } };
});

route('DELETE', '/api/trials/:id', (req, res, p) => {
  const { row } = ownedTrial(req, p.id);
  db.prepare('DELETE FROM trials WHERE id = ?').run(row.id);
  fs.rmSync(path.join(UPLOAD_DIR, row.id), { recursive: true, force: true });
  return { ok: true };
});

route('POST', '/api/trials/:id/ask', async (req, res, p) => {
  const { u, row } = ownedTrial(req, p.id);
  const plan = PLANS[u.plan] || PLANS.free;
  const used = db.prepare('SELECT COUNT(*) AS n FROM cross_exams WHERE trial_id = ?').get(row.id).n;
  if (used >= plan.crossExam) throw fail(402, `The ${plan.name} plan includes ${plan.crossExam} cross-examination questions per trial. Upgrade for more.`);
  const b = await json(req, 10e3);
  const juror = Number(b.juror); const question = String(b.question || '').trim().slice(0, 500);
  if (!question) throw fail(400, 'Ask a question');
  const listing = JSON.parse(row.listing); const verdict = JSON.parse(row.verdict);
  if (!verdict.jurors[juror]) throw fail(400, 'Unknown juror');
  const history = db.prepare('SELECT question, answer FROM cross_exams WHERE trial_id = ? AND juror = ? ORDER BY id').all(row.id, juror);
  const answer = await crossExamine(listing, verdict, juror, question, history);
  db.prepare('INSERT INTO cross_exams (trial_id, juror, question, answer) VALUES (?,?,?,?)').run(row.id, juror, question, answer);
  return { answer, remaining: plan.crossExam - used - 1 };
});

route('GET', '/api/public/trials/:shareId', (req, res, p) => {
  const row = db.prepare('SELECT * FROM trials WHERE share_id = ?').get(p.shareId);
  if (!row) throw fail(404, 'Report not found');
  const owner = row.user_id ? db.prepare('SELECT name, brokerage, email, contact_email, plan FROM users WHERE id = ?').get(row.user_id) : null;
  const plan = owner ? (PLANS[owner.plan] || PLANS.free) : PLANS.free;
  const ownerEmail = owner ? (owner.contact_email || (owner.email && !owner.email.endsWith('.homejury') ? owner.email : '')) : '';
  return {
    trial: rowToTrial(row),
    agent: owner ? { name: owner.name, brokerage: owner.brokerage, email: ownerEmail } : { name: 'HomeJury Demo', brokerage: 'Sample report', email: '' },
    whiteLabel: plan.whiteLabel,
  };
});

// billing (Lemon Squeezy + Demo fallback)
route('POST', '/api/billing/checkout', async (req, res) => {
  const u = requireUser(req);
  const b = await json(req, 10e3);
  const plan = String(b.plan || '');
  if (!['agent'].includes(plan)) throw fail(400, 'Unknown plan');
  if (billing.billingLive()) return { url: await billing.createCheckout({ user: u, plan, appUrl: APP_URL }) };
  if (!DEMO_BILLING) throw fail(503, 'Billing is not configured');
  db.prepare('UPDATE users SET plan = ? WHERE id = ?').run(plan, u.id); // demo mode: instant upgrade
  refreshSession(req, res, u.id);
  return { url: `/app?upgraded=${plan}`, demo: true };
});

route('POST', '/api/billing/portal', async (req, res) => {
  const u = requireUser(req);
  if (billing.billingLive()) return { url: await billing.createPortal() };
  if (DEMO_BILLING) { db.prepare(`UPDATE users SET plan = 'free' WHERE id = ?`).run(u.id); refreshSession(req, res, u.id); return { url: '/app?downgraded=1', demo: true }; }
  throw fail(400, 'No active subscription');
});

route('POST', '/api/lemonsqueezy/webhook', async (req) => {
  const raw = await readBody(req, 1e6);
  const event = billing.verifyWebhook(raw, req.headers['x-signature']);
  if (!event) throw fail(400, 'Bad signature');
  const eventName = event?.meta?.event_name;
  const custom = event?.meta?.custom_data || {};
  const attrs = event?.data?.attributes || {};
  const userId = Number(custom.user_id);
  const lsCustomerId = attrs.customer_id ? String(attrs.customer_id) : null;

  if (['order_created', 'subscription_created', 'subscription_updated'].includes(eventName)) {
    const status = String(attrs.status || 'active');
    const active = ['active', 'on_trial', 'past_due', 'paid'].includes(status);
    const nextPlan = active ? 'agent' : 'free';
    if (userId) db.prepare('UPDATE users SET plan = ?, ls_customer_id = COALESCE(?, ls_customer_id) WHERE id = ?').run(nextPlan, lsCustomerId, userId);
    else if (lsCustomerId) db.prepare('UPDATE users SET plan = ? WHERE ls_customer_id = ?').run(nextPlan, lsCustomerId);
  } else if (['subscription_cancelled', 'subscription_expired'].includes(eventName)) {
    if (userId) db.prepare(`UPDATE users SET plan = 'free' WHERE id = ?`).run(userId);
    else if (lsCustomerId) db.prepare(`UPDATE users SET plan = 'free' WHERE ls_customer_id = ?`).run(lsCustomerId);
  }
  return { received: true };
});

// ---------------------------------------------------------------------------
// http server
// ---------------------------------------------------------------------------
const PAGES = { '/': 'index.html', '/app': 'app.html', '/pricing': 'index.html', '/blog': 'blog/index.html', '/blog/': 'blog/index.html', '/privacy': 'privacy.html' };

async function handleRequest(req, res) {
  const url = new URL(req.url, APP_URL);
  const pathname = decodeURIComponent(url.pathname);
  try {
    if (pathname.startsWith('/api/trials-photo/') && req.method === 'GET') {
      const m = /^\/api\/trials-photo\/([^/]+)\/(\d+)$/.exec(pathname);
      if (!m) return send(res, 404, 'Not found');
      const [, tid, numStr] = m;
      const idx = Number(numStr);
      const dir = path.join(UPLOAD_DIR, tid);
      const diskFile = fs.existsSync(dir) ? fs.readdirSync(dir).find(n => n.startsWith(`${idx}.`)) : null;
      if (diskFile) return serveFile(res, path.join(dir, diskFile), 'public, max-age=86400', false);
      const row = db.prepare('SELECT photos_data FROM trials WHERE id = ?').get(tid);
      if (!row?.photos_data) return send(res, 404, 'Not found');
      try {
        const list = JSON.parse(row.photos_data);
        const item = list[idx - 1];
        const dm = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(item || ''));
        if (!dm) return send(res, 404, 'Not found');
        const buf = Buffer.from(dm[2], 'base64');
        res.writeHead(200, { 'Content-Type': dm[1], 'Content-Length': buf.length, 'Cache-Control': 'public, max-age=86400', ...SEC_HEADERS });
        return res.end(buf);
      } catch { return send(res, 404, 'Not found'); }
    }
    if (pathname.startsWith('/api/')) {
      for (const r of routes) {
        if (r.method !== req.method) continue;
        const m = r.re.exec(pathname);
        if (m) {
          const out = await r.handler(req, res, m.groups || {});
          if (out?.redirect) { res.writeHead(302, { Location: out.redirect, ...SEC_HEADERS }); return res.end(); }
          return send(res, 200, out);
        }
      }
      return send(res, 404, { error: 'Not found' });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
    const isHead = req.method === 'HEAD';
    if (PAGES[pathname]) return serveFile(res, path.join(PUBLIC, PAGES[pathname]), 'no-cache', isHead);
    if (/^\/r\/[\w-]+$/.test(pathname)) return serveFile(res, path.join(PUBLIC, 'report.html'), 'no-cache', isHead);
    if (/^\/blog\/[\w-]+$/.test(pathname)) {
      const f = path.join(PUBLIC, `${pathname.slice(1)}.html`);
      if (fs.existsSync(f)) return serveFile(res, f, 'public, max-age=300', isHead);
    }
    if (pathname.startsWith('/uploads/')) {
      const f = path.resolve(UPLOAD_DIR, '.' + pathname.slice('/uploads'.length));
      if (!f.startsWith(UPLOAD_DIR)) return send(res, 403, 'Forbidden');
      return serveFile(res, f, 'public, max-age=86400', isHead);
    }
    const f = path.resolve(PUBLIC, '.' + pathname);
    if (!f.startsWith(PUBLIC)) return send(res, 403, 'Forbidden');
    return serveFile(res, f, 'public, max-age=300', isHead);
  } catch (err) {
    const status = err.status || 500;
    if (status === 500) console.error(err);
    return send(res, status, { error: status === 500 ? 'Something went wrong' : err.message });
  }
}

const ready = (async () => {
  await ensureDemo();
  db.prepare(`DELETE FROM sessions WHERE expires_at <= datetime('now')`).run();
})();

const server = http.createServer(async (req, res) => {
  await ready;
  return handleRequest(req, res);
});

if (!process.env.VERCEL) {
  await ready;
  server.listen(PORT, () => {
    console.log(`\n  ⚖️  HomeJury running at ${APP_URL}`);
    console.log(`     AI engine : ${aiEnabled() ? 'Gemini (live)' : 'Simulator (set GEMINI_API_KEY for real AI)'}`);
    console.log(`     Billing   : ${billing.billingLive() ? 'Stripe (live)' : DEMO_BILLING ? 'Demo mode (instant upgrades)' : 'disabled'}\n`);
  });
}

export default async function handler(req, res) {
  await ready;
  return handleRequest(req, res);
}

export { server };
