import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  getCurrentUser,
  SESSION_COOKIE,
  upsertProfile,
} from '@/lib/auth/session';
import { getDb } from '@/lib/db/sqlite';
import { handleApiError } from '@/lib/http';

const AuthSchema = z.object({
  displayName: z.string().trim().min(1, 'Please enter your name').max(60),
  email: z.string().trim().email().optional().or(z.literal('')),
  upiId: z.string().trim().max(80).optional().or(z.literal('')),
  provider: z.enum(['guest', 'magic_link', 'google', 'switch']).default('guest'),
  switchUserId: z.string().uuid().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = AuthSchema.parse(await req.json());

    if (body.provider === 'switch' && body.switchUserId) {
      // Allow switching between existing personas on a demo trip
      const db = getDb();
      const row = db
        .prepare(
          `SELECT p.id, p.display_name, p.email, p.upi_id, p.auth_provider
           FROM profiles p
           JOIN trip_members tm ON tm.user_id = p.id
           JOIN trips t ON t.id = tm.trip_id
           WHERE p.id = ? AND t.is_demo = 1
           LIMIT 1`
        )
        .get(body.switchUserId) as
        | {
            id: string;
            display_name: string;
            email: string | null;
            upi_id: string | null;
            auth_provider: string;
          }
        | undefined;

      if (!row) {
        return NextResponse.json(
          { error: 'Demo persona not found.' },
          { status: 404 }
        );
      }

      const res = NextResponse.json({
        user: {
          id: row.id,
          displayName: row.display_name,
          email: row.email,
          upiId: row.upi_id,
          authProvider: row.auth_provider,
        },
      });
      res.cookies.set(SESSION_COOKIE, row.id, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 30,
      });
      return res;
    }

    const existing = await getCurrentUser();
    const profile = upsertProfile({
      id: existing?.authProvider === body.provider ? existing.id : undefined,
      displayName: body.displayName,
      email: body.email ? body.email : null,
      upiId: body.upiId ? body.upiId : null,
      authProvider: body.provider,
    });

    const res = NextResponse.json({ user: profile });
    res.cookies.set(SESSION_COOKIE, profile.id, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
