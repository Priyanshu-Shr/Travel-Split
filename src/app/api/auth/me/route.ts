import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  getCurrentUser,
  SESSION_COOKIE,
  upsertProfile,
} from '@/lib/auth/session';
import { handleApiError } from '@/lib/http';

const UpdateProfileSchema = z.object({
  displayName: z.string().trim().min(1, 'Name is required').max(60),
  upiId: z.string().trim().max(80).nullable().optional(),
});

export async function GET() {
  const user = await getCurrentUser();
  return NextResponse.json({ user });
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
    }
    const body = UpdateProfileSchema.parse(await req.json());
    const updated = upsertProfile({
      id: user.id,
      displayName: body.displayName,
      upiId: body.upiId === undefined ? user.upiId : body.upiId,
    });
    const res = NextResponse.json({ user: updated });
    res.cookies.set(SESSION_COOKIE, updated.id, {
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
