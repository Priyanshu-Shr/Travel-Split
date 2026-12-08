import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth/session';
import { createExpenseWithSplits } from '@/lib/db/repository';
import { EXPENSE_CATEGORIES } from '@/lib/finance';
import { handleApiError } from '@/lib/http';

const ExpenseSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(120),
  amount: z.number().int().positive('Amount must be positive'),
  category: z.enum(EXPENSE_CATEGORIES as [string, ...string[]]),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid expense date'),
  paidBy: z.string().uuid(),
  splitType: z.enum(['equal', 'exact', 'percentage', 'shares']),
  isFixedCost: z.boolean().default(false),
  stopId: z.string().uuid().nullable().optional(),
  notes: z.string().max(500).nullable().optional(),
  receiptUrl: z.string().max(1000).nullable().optional(),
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
    .min(1, 'Select at least one participant'),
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
    const body = ExpenseSchema.parse(await req.json());
    const expenseId = createExpenseWithSplits(id, user.id, body as never);
    return NextResponse.json({ expenseId }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
