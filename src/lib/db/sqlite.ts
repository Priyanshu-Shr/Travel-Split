import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const globalForDb = globalThis as unknown as {
  __tripsplitDb?: DatabaseSync;
};

function initSchema(db: DatabaseSync) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      email TEXT NULL,
      avatar_url TEXT NULL,
      upi_id TEXT NULL,
      auth_provider TEXT NOT NULL DEFAULT 'guest',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS trips (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      origin TEXT NOT NULL,
      destination TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'INR',
      timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
      join_code TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL CHECK (status IN ('planning','ongoing','closed')) DEFAULT 'ongoing',
      closed_at TEXT NULL,
      budget INTEGER NULL,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS trip_members (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('admin','member')) DEFAULT 'member',
      joined_at TEXT NOT NULL,
      left_at TEXT NULL,
      UNIQUE(trip_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS stops (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      position INTEGER NOT NULL,
      name TEXT NOT NULL,
      lat REAL NULL,
      lng REAL NULL,
      arrival_at TEXT NULL,
      departure_at TEXT NULL,
      stay_minutes INTEGER NULL,
      notes TEXT NULL,
      mode_to_next TEXT NULL CHECK (mode_to_next IN ('car','bus','train','flight','bike','walk')),
      version INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL,
      UNIQUE(trip_id, position)
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      amount INTEGER NOT NULL CHECK (amount > 0),
      category TEXT NOT NULL CHECK (category IN ('stay','food','transport','activities','shopping','other')),
      expense_date TEXT NOT NULL,
      paid_by TEXT NOT NULL REFERENCES trip_members(id),
      split_type TEXT NOT NULL CHECK (split_type IN ('equal','exact','percentage','shares')),
      is_fixed_cost INTEGER NOT NULL DEFAULT 0,
      stop_id TEXT NULL REFERENCES stops(id) ON DELETE SET NULL,
      notes TEXT NULL,
      receipt_url TEXT NULL,
      original_amount INTEGER NULL,
      original_currency TEXT NULL,
      fx_rate REAL NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      deleted_at TEXT NULL
    );

    CREATE TABLE IF NOT EXISTS expense_splits (
      id TEXT PRIMARY KEY,
      expense_id TEXT NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
      member_id TEXT NOT NULL REFERENCES trip_members(id),
      share INTEGER NOT NULL CHECK (share >= 0),
      force_included INTEGER NOT NULL DEFAULT 0,
      UNIQUE(expense_id, member_id)
    );

    CREATE TABLE IF NOT EXISTS transfers (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      from_member TEXT NOT NULL REFERENCES trip_members(id),
      to_member TEXT NOT NULL REFERENCES trip_members(id),
      amount INTEGER NOT NULL CHECK (amount > 0),
      transfer_date TEXT NOT NULL,
      note TEXT NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      deleted_at TEXT NULL
    );

    CREATE TABLE IF NOT EXISTS category_budgets (
      trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      category TEXT NOT NULL CHECK (category IN ('stay','food','transport','activities','shopping','other')),
      amount INTEGER NOT NULL CHECK (amount > 0),
      PRIMARY KEY (trip_id, category)
    );

    CREATE TABLE IF NOT EXISTS settlement_payments (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      from_member TEXT NOT NULL REFERENCES trip_members(id),
      to_member TEXT NOT NULL REFERENCES trip_members(id),
      amount INTEGER NOT NULL CHECK (amount > 0),
      status TEXT NOT NULL CHECK (status IN ('pending','paid')) DEFAULT 'pending',
      paid_at TEXT NULL
    );

    CREATE TABLE IF NOT EXISTS activity_log (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      actor TEXT NOT NULL,
      type TEXT NOT NULL,
      payload TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS geocode_cache (
      query TEXT PRIMARY KEY,
      lat REAL NULL,
      lng REAL NULL,
      display_name TEXT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_stop_cache (
      stop_name TEXT PRIMARY KEY,
      payload TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
}

export function getDb(): DatabaseSync {
  if (!globalForDb.__tripsplitDb) {
    const dataDir = path.join(process.cwd(), 'data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    const dbPath = path.join(dataDir, 'tripsplit.db');
    const db = new DatabaseSync(dbPath);
    initSchema(db);
    globalForDb.__tripsplitDb = db;
  }
  return globalForDb.__tripsplitDb;
}
