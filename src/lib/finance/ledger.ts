import { checkMemberEligibility } from './eligibility';
import type {
  ExcludedExpenseEntry,
  ExpenseRecord,
  LedgerEntry,
  MemberLedger,
  MemberRecord,
  TransferRecord,
} from './types';

/**
 * X14 – Explain my balance (ledger drill-down).
 * Computes every expense and transfer affecting a member with a running balance.
 * Property: finalRunningBalance === computeBalances(...).net exactly.
 */
export function computeMemberLedger(params: {
  memberId: string;
  members: MemberRecord[];
  expenses: ExpenseRecord[];
  transfers?: TransferRecord[];
  timezone?: string;
}): MemberLedger {
  const {
    memberId,
    members,
    expenses,
    transfers = [],
    timezone = 'Asia/Kolkata',
  } = params;

  const member = members.find((m) => m.id === memberId);
  if (!member) {
    throw new Error(`Member ${memberId} not found.`);
  }
  const memberNameMap = new Map(members.map((m) => [m.id, m.displayName]));

  type TimelineItem =
    | { kind: 'expense'; date: string; createdAt: string; expense: ExpenseRecord }
    | { kind: 'transfer'; date: string; createdAt: string; transfer: TransferRecord };

  const timeline: TimelineItem[] = [];
  for (const e of expenses) {
    if (e.deletedAt) continue;
    timeline.push({
      kind: 'expense',
      date: e.expenseDate,
      createdAt: e.createdAt ?? '',
      expense: e,
    });
  }
  for (const t of transfers) {
    if (t.deletedAt) continue;
    timeline.push({
      kind: 'transfer',
      date: t.transferDate,
      createdAt: t.createdAt ?? '',
      transfer: t,
    });
  }

  timeline.sort((a, b) => {
    const dCmp = a.date.localeCompare(b.date);
    if (dCmp !== 0) return dCmp;
    return a.createdAt.localeCompare(b.createdAt);
  });

  const entries: LedgerEntry[] = [];
  const excludedExpenses: ExcludedExpenseEntry[] = [];
  let runningBalance = 0;

  for (const item of timeline) {
    if (item.kind === 'expense') {
      const exp = item.expense;
      const split = exp.splits.find((s) => s.memberId === memberId);
      const isPayer = exp.paidBy === memberId;

      if (isPayer || split) {
        const paidContribution = isPayer ? exp.amount : 0;
        const memberShare = split ? split.share : 0;
        const delta = paidContribution - memberShare;
        runningBalance += delta;

        entries.push({
          kind: 'expense',
          id: exp.id,
          date: exp.expenseDate,
          title: exp.title,
          totalAmount: exp.amount,
          paidBy: exp.paidBy,
          paidByName: memberNameMap.get(exp.paidBy) ?? 'Unknown',
          memberShare,
          delta,
          runningBalance,
          forceIncluded: split?.forceIncluded ?? false,
          isFixedCost: exp.isFixedCost,
          category: exp.category,
        });
      } else {
        const elig = checkMemberEligibility(member, exp.expenseDate, timezone);
        excludedExpenses.push({
          expenseId: exp.id,
          date: exp.expenseDate,
          title: exp.title,
          totalAmount: exp.amount,
          paidByName: memberNameMap.get(exp.paidBy) ?? 'Unknown',
          reason: elig.eligible ? 'Not selected' : elig.reason!,
        });
      }
    } else {
      const tr = item.transfer;
      if (tr.fromMember === memberId || tr.toMember === memberId) {
        const delta = tr.fromMember === memberId ? tr.amount : -tr.amount;
        runningBalance += delta;
        const fromName = memberNameMap.get(tr.fromMember) ?? 'Unknown';
        const toName = memberNameMap.get(tr.toMember) ?? 'Unknown';

        entries.push({
          kind: 'transfer',
          id: tr.id,
          date: tr.transferDate,
          title: `Transfer: ${fromName} → ${toName}`,
          totalAmount: tr.amount,
          memberShare: 0,
          delta,
          runningBalance,
          forceIncluded: false,
          isFixedCost: false,
          note: tr.note,
        });
      }
    }
  }

  return {
    memberId,
    entries,
    excludedExpenses,
    finalRunningBalance: runningBalance,
  };
}
