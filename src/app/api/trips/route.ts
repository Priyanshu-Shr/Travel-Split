import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth/session';
import { createTrip, listUserTrips } from '@/lib/db/repository';
import { TRAVEL_MODES } from '@/lib/finance';
import { handleApiError } from '@/lib/http';

const CreateTripSchema = z
  .object({
    name: z.string().trim().min(1, 'Trip name is required').max(100),
    origin: z.string().trim().min(1, 'Origin is required').max(100),
    destination: z.string().trim().min(1, 'Destination is required').max(100),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid start date'),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid end date'),
    currency: z.string().trim().length(3).default('INR'),
    status: z.enum(['planning', 'ongoing']).default('ongoing'),
    budget: z.number().int().positive().nullable().optional(),
    originMode: z.enum(TRAVEL_MODES as [string, ...string[]]).optional(),
    intermediateStops: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(100),
          modeToNext: z.enum(TRAVEL_MODES as [string, ...string[]]).optional(),
        })
      )
      .optional(),
  })
  .refine((d) => d.endDate >= d.startDate, {
    message: 'End date must be on or after start date.',
    path: ['endDate'],
  });

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const trips = listUserTrips(user.id);
    return NextResponse.json({ trips });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const body = CreateTripSchema.parse(await req.json());
    const trip = createTrip({
      userId: user.id,
      name: body.name,
      origin: body.origin,
      destination: body.destination,
      startDate: body.startDate,
      endDate: body.endDate,
      currency: body.currency,
      status: body.status,
      budget: body.budget ?? null,
      originMode: body.originMode as never,
      intermediateStops: body.intermediateStops as never,
    });
    return NextResponse.json({ trip }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
