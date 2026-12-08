import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth/session';
import {
  deleteTrip,
  getTripBundle,
  updateTripSettings,
} from '@/lib/db/repository';
import { EXPENSE_CATEGORIES } from '@/lib/finance';
import { handleApiError } from '@/lib/http';

const UpdateTripSchema = z.object({
  version: z.number().int().positive(),
  name: z.string().trim().min(1).max(100).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  currency: z.string().trim().length(3).optional(),
  status: z.enum(['planning', 'ongoing']).optional(),
  budget: z.number().int().positive().nullable().optional(),
  categoryBudgets: z
    .record(
      z.enum(EXPENSE_CATEGORIES as [string, ...string[]]),
      z.number().int().nonnegative().nullable()
    )
    .optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { id } = await context.params;
    const bundle = getTripBundle(id, user.id);
    return NextResponse.json(bundle);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { id } = await context.params;
    const body = UpdateTripSchema.parse(await req.json());
    const trip = updateTripSettings(id, user.id, body as never);
    return NextResponse.json({ trip });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { id } = await context.params;
    deleteTrip(id, user.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
