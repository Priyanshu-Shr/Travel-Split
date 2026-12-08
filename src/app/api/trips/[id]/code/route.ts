import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/session';
import { regenerateJoinCode } from '@/lib/db/repository';
import { handleApiError } from '@/lib/http';

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { id } = await context.params;
    const joinCode = regenerateJoinCode(id, user.id);
    return NextResponse.json({ joinCode });
  } catch (err) {
    return handleApiError(err);
  }
}
