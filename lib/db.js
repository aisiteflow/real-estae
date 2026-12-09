// HomeJury - persistence layer (built-in node:sqlite, zero native deps)
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = process.env.DATA_DIR || (process.env.VERCEL ? '/tmp/homejury-data' : path.resolve('data'));
fs.mkdirSync(path.join(DATA_DIR, 'uploads'), { recursive: true });

export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
export const db = new DatabaseSync(path.join(DATA_DIR, 'homejury.db'));

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    email         TEXT NOT NULL UNIQUE,
    name          TEXT NOT NULL,
    brokerage     TEXT DEFAULT '',
    password_hash TEXT NOT NULL,
    plan          TEXT NOT NULL DEFAULT 'free',
    stripe_customer_id TEXT,
    created_at    TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token      TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS trials (
    id          TEXT PRIMARY KEY,
    user_id     INTEGER REFERENCES users(id) ON DELETE CASCADE,
    share_id    TEXT NOT NULL UNIQUE,
    address     TEXT NOT NULL,
    price       REAL NOT NULL,
    listing     TEXT NOT NULL,   -- JSON: the submitted listing facts
    verdict     TEXT NOT NULL,   -- JSON: the full jury verdict
    photos      INTEGER NOT NULL DEFAULT 0,
    engine      TEXT NOT NULL,   -- 'gemini' | 'simulator'
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS cross_exams (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    trial_id   TEXT NOT NULL REFERENCES trials(id) ON DELETE CASCADE,
    juror      INTEGER NOT NULL,
    question   TEXT NOT NULL,
    answer     TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_trials_user ON trials(user_id, created_at);
`);

try { db.exec(`ALTER TABLE users ADD COLUMN google_id TEXT`); } catch { /* exists */ }
try { db.exec(`ALTER TABLE users ADD COLUMN ls_customer_id TEXT`); } catch { /* exists */ }
try { db.exec(`ALTER TABLE users ADD COLUMN username TEXT`); } catch { /* exists */ }
try { db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users(username) WHERE username IS NOT NULL`); } catch { /* exists */ }
try { db.exec(`ALTER TABLE users ADD COLUMN contact_email TEXT DEFAULT ''`); } catch { /* exists */ }
try { db.exec(`ALTER TABLE trials ADD COLUMN photos_data TEXT DEFAULT '[]'`); } catch { /* exists */ }

// Week 1 Plans: Free ($0) + Agent ($39/mo via Lemon Squeezy).
export const PLANS = {
  free:  { name: 'Free',  price: 0,  trialsPerMonth: 2,  jurors: 12, whiteLabel: false, crossExam: 3 },
  agent: { name: 'Agent', price: 39, trialsPerMonth: 20, jurors: 12, whiteLabel: false, crossExam: 50 },
};

export function trialsThisMonth(userId) {
  const row = db.prepare(
    `SELECT COUNT(*) AS n FROM trials WHERE user_id = ? AND created_at >= datetime('now','start of month')`
  ).get(userId);
  return row.n;
}

export function publicUser(u) {
  if (!u) return null;
  const plan = PLANS[u.plan] || PLANS.free;
  const used = trialsThisMonth(u.id);
  const realEmail = u.contact_email || (u.email && !u.email.endsWith('.homejury') ? u.email : '');
  return {
    id: u.id, email: u.email, contactEmail: realEmail, username: u.username || '', name: u.name, brokerage: u.brokerage,
    plan: u.plan, planName: plan.name,
    trialsUsed: used, trialsLimit: plan.trialsPerMonth,
    trialsLeft: Math.max(0, plan.trialsPerMonth - used),
    whiteLabel: plan.whiteLabel,
  };
}
