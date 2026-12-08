import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth/session';
import {
  softDeleteExpense,
  updateExpenseWithSplits,
} from '@/lib/db/repository';
import { EXPENSE_CATEGORIES } from '@/lib/finance';
import { handleApiError } from '@/lib/http';

const UpdateExpenseSchema = z.object({
  version: z.number().int().positive(),
  title: z.string().trim().min(1).max(120),
  amount: z.number().int().positive(),
  category: z.enum(EXPENSE_CATEGORIES as [string, ...string[]]),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  paidBy: z.string().uuid(),
  splitType: z.enum(['equal', 'exact', 'percentage', 'shares']),
  isFixedCost: z.boolean().default(false),
  stopId: z.string().uuid().nullable().optional(),
  notes: z.string().max(500).nullable().optional(),
  originalAmount: z.number().int().positive().nullable().optional(),
  originalCurrency: z.string().trim().length(3).nullable().optional(),
  fxRate: z.number().positive().nullable().optional(),
  splits: z
    .array(
      z.object({
        memberId: z.string().uuid(),
        share: z.number().int().nonnegative(),
        forceIncluded: z.boolean().optional(),
      })
    )
    .min(1),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string; expenseId: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { id, expenseId } = await context.params;
    const body = UpdateExpenseSchema.parse(await req.json());
    updateExpenseWithSplits(id, expenseId, user.id, body as never);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string; expenseId: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { id, expenseId } = await context.params;
    softDeleteExpense(id, expenseId, user.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
