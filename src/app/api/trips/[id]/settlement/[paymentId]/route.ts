import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth/session';
import { toggleSettlementPaymentStatus } from '@/lib/db/repository';
import { handleApiError } from '@/lib/http';

const StatusSchema = z.object({
  status: z.enum(['pending', 'paid']),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string; paymentId: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { id, paymentId } = await context.params;
    const body = StatusSchema.parse(await req.json());
    toggleSettlementPaymentStatus(id, paymentId, user.id, body.status);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
