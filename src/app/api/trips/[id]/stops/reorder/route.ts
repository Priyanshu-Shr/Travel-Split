import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth/session';
import { reorderStops } from '@/lib/db/repository';
import { handleApiError } from '@/lib/http';

const ReorderSchema = z.object({
  orderedIds: z.array(z.string().uuid()).min(1),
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
    const body = ReorderSchema.parse(await req.json());
    reorderStops(id, user.id, body.orderedIds);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
