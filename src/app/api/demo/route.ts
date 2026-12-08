import { NextResponse } from 'next/server';
import { getCurrentUser, SESSION_COOKIE } from '@/lib/auth/session';
import { createDemoTripSandbox } from '@/lib/db/seed-demo';
import { handleApiError } from '@/lib/http';

export async function POST() {
  try {
    const user = await getCurrentUser();
    const demo = createDemoTripSandbox(user?.id ?? null);
    const res = NextResponse.json({ tripId: demo.tripId });
    res.cookies.set(SESSION_COOKIE, demo.adminUserId, {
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
