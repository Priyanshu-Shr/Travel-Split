import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth/session';
import { closeOrReopenTrip } from '@/lib/db/repository';
import { handleApiError } from '@/lib/http';

const CloseSchema = z.object({
  action: z.enum(['close', 'reopen']),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { id } = await context.params;
    const body = CloseSchema.parse(await req.json());
    closeOrReopenTrip(id, user.id, body.action);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
