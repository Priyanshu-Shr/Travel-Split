import { cookies } from 'next/headers';
import crypto from 'node:crypto';
import { getDb } from '@/lib/db/sqlite';

export const SESSION_COOKIE = 'ts_session';

export interface UserProfile {
  id: string;
  displayName: string;
  email: string | null;
  upiId: string | null;
  authProvider: string;
}

export async function getCurrentUser(): Promise<UserProfile | null> {
  const cookieStore = await cookies();
  const userId = cookieStore.get(SESSION_COOKIE)?.value;
  if (!userId) return null;

  const db = getDb();
  const row = db
    .prepare(
      'SELECT id, display_name, email, upi_id, auth_provider FROM profiles WHERE id = ?'
    )
    .get(userId) as
    | {
        id: string;
        display_name: string;
        email: string | null;
        upi_id: string | null;
        auth_provider: string;
      }
    | undefined;

  if (!row) return null;
  return {
    id: row.id,
    displayName: row.display_name,
    email: row.email,
    upiId: row.upi_id,
    authProvider: row.auth_provider,
  };
}

export function upsertProfile(input: {
  id?: string;
  displayName: string;
  email?: string | null;
  upiId?: string | null;
  authProvider?: string;
}): UserProfile {
  const db = getDb();
  const id = input.id ?? crypto.randomUUID();
  const existing = db
    .prepare('SELECT id FROM profiles WHERE id = ?')
    .get(id) as { id: string } | undefined;

  if (existing) {
    db.prepare(
      'UPDATE profiles SET display_name = ?, email = COALESCE(?, email), upi_id = COALESCE(?, upi_id) WHERE id = ?'
    ).run(
      input.displayName.trim(),
      input.email ?? null,
      input.upiId ?? null,
      id
    );
  } else {
    db.prepare(
      'INSERT INTO profiles (id, display_name, email, upi_id, auth_provider, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(
      id,
      input.displayName.trim(),
      input.email ?? null,
      input.upiId ?? null,
      input.authProvider ?? 'guest',
      new Date().toISOString()
    );
  }

  const row = db
    .prepare(
      'SELECT id, display_name, email, upi_id, auth_provider FROM profiles WHERE id = ?'
    )
    .get(id) as {
    id: string;
    display_name: string;
    email: string | null;
    upi_id: string | null;
    auth_provider: string;
  };

  return {
    id: row.id,
    displayName: row.display_name,
    email: row.email,
    upiId: row.upi_id,
    authProvider: row.auth_provider,
  };
}
