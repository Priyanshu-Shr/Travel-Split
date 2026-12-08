import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth/session';
import { insertStopAfter } from '@/lib/db/repository';
import { TRAVEL_MODES } from '@/lib/finance';
import { handleApiError } from '@/lib/http';

const CreateStopSchema = z.object({
  afterStopId: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(1, 'Stop name is required').max(100),
  arrivalAt: z.string().nullable().optional(),
  departureAt: z.string().nullable().optional(),
  stayMinutes: z.number().int().nonnegative().nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
  modeToNext: z
    .enum(TRAVEL_MODES as [string, ...string[]])
    .nullable()
    .optional(),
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
    const body = CreateStopSchema.parse(await req.json());
    const stopId = insertStopAfter(id, user.id, body as never);
    return NextResponse.json({ stopId }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
