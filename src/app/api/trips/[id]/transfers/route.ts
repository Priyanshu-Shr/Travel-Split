import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth/session';
import { createTransfer } from '@/lib/db/repository';
import { handleApiError } from '@/lib/http';

const TransferSchema = z.object({
  fromMember: z.string().uuid(),
  toMember: z.string().uuid(),
  amount: z.number().int().positive('Transfer amount must be positive'),
  transferDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  note: z.string().max(240).nullable().optional(),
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
    const body = TransferSchema.parse(await req.json());
    const transferId = createTransfer(id, user.id, body);
    return NextResponse.json({ transferId }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
