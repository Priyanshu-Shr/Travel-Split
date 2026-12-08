import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth/session';
import { updateMember } from '@/lib/db/repository';
import { handleApiError } from '@/lib/http';

const UpdateMemberSchema = z.object({
  type: z.enum(['set_role', 'mark_left', 'rejoin', 'remove']),
  role: z.enum(['admin', 'member']).optional(),
  leftAt: z.string().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string; memberId: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { id, memberId } = await context.params;
    const body = UpdateMemberSchema.parse(await req.json());
    updateMember(id, user.id, memberId, body);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string; memberId: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { id, memberId } = await context.params;
    updateMember(id, user.id, memberId, { type: 'remove' });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
