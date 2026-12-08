import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser, SESSION_COOKIE, upsertProfile } from '@/lib/auth/session';
import { checkRateLimit } from '@/lib/db/rate-limit';
import { getJoinPreview, joinTripByCode } from '@/lib/db/repository';
import { handleApiError } from '@/lib/http';

const JoinSchema = z.object({
  code: z.string().trim().min(4, 'Join code is required').max(12),
  guestName: z.string().trim().min(1).max(60).optional(),
});

export async function GET(req: NextRequest) {
  try {
    const ip = req.headers.get('x-forwarded-for') ?? 'local';
    const rl = checkRateLimit(`join-preview:${ip}`, 30, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Too many requests. Try again in ${rl.retryAfterSeconds}s.` },
        { status: 429 }
      );
    }

    const code = req.nextUrl.searchParams.get('code') ?? '';
    if (!code.trim()) {
      return NextResponse.json({ error: 'Join code is required.' }, { status: 400 });
    }
    const preview = getJoinPreview(code);
    return NextResponse.json(preview);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get('x-forwarded-for') ?? 'local';
    const rl = checkRateLimit(`join-submit:${ip}`, 15, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Too many join attempts. Retry in ${rl.retryAfterSeconds}s.` },
        { status: 429 }
      );
    }

    const body = JoinSchema.parse(await req.json());
    let user = await getCurrentUser();
    let newCookieUserId: string | null = null;

    if (!user) {
      if (!body.guestName) {
        return NextResponse.json(
          { error: 'Please sign in or enter your display name to join.' },
          { status: 401 }
        );
      }
      user = upsertProfile({
        displayName: body.guestName,
        authProvider: 'guest',
      });
      newCookieUserId = user.id;
    }

    const result = joinTripByCode(body.code, user.id);
    const res = NextResponse.json(result);
    if (newCookieUserId) {
      res.cookies.set(SESSION_COOKIE, newCookieUserId, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 30,
      });
    }
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
