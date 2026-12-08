import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth/session';
import { deleteStop, updateStop } from '@/lib/db/repository';
import { TRAVEL_MODES } from '@/lib/finance';
import { handleApiError } from '@/lib/http';

const UpdateStopSchema = z.object({
  version: z.number().int().positive(),
  name: z.string().trim().min(1).max(100).optional(),
  arrivalAt: z.string().nullable().optional(),
  departureAt: z.string().nullable().optional(),
  stayMinutes: z.number().int().nonnegative().nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
  modeToNext: z
    .enum(TRAVEL_MODES as [string, ...string[]])
    .nullable()
    .optional(),
  lat: z.number().nullable().optional(),
  lng: z.number().nullable().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string; stopId: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { id, stopId } = await context.params;
    const body = UpdateStopSchema.parse(await req.json());
    updateStop(id, stopId, user.id, body as never);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string; stopId: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { id, stopId } = await context.params;
    deleteStop(id, stopId, user.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
