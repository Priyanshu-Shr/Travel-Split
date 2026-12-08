import type {
  ExpenseRecord,
  MemberBalance,
  MemberRecord,
  TransferRecord,
} from './types';

/**
 * Section 8.3 + X15 Balances:
 * For each member:
 *   paid = sum(amount of non-deleted expenses they paid)
 *   consumed = sum(their share rows in non-deleted expenses)
 *   transfersOut = sum(non-deleted transfers where fromMember === memberId)
 *   transfersIn = sum(non-deleted transfers where toMember === memberId)
 *   net = paid - consumed + transfersOut - transfersIn
 *
 * Sum of all nets always equals 0.
 */
export function computeBalances(
  members: Pick<MemberRecord, 'id'>[],
  expenses: ExpenseRecord[],
  transfers: TransferRecord[] = []
): MemberBalance[] {
  const map = new Map<string, MemberBalance>();

  for (const m of members) {
    map.set(m.id, {
      memberId: m.id,
      paid: 0,
      consumed: 0,
      transfersOut: 0,
      transfersIn: 0,
      net: 0,
    });
  }

  for (const exp of expenses) {
    if (exp.deletedAt) continue;

    const payerEntry = map.get(exp.paidBy);
    if (payerEntry) {
      payerEntry.paid += exp.amount;
    }

    for (const split of exp.splits) {
      const memberEntry = map.get(split.memberId);
      if (memberEntry) {
        memberEntry.consumed += split.share;
      }
    }
  }

  for (const tr of transfers) {
    if (tr.deletedAt) continue;

    const fromEntry = map.get(tr.fromMember);
    if (fromEntry) {
      fromEntry.transfersOut += tr.amount;
    }

    const toEntry = map.get(tr.toMember);
    if (toEntry) {
      toEntry.transfersIn += tr.amount;
    }
  }

  const result: MemberBalance[] = [];
  for (const m of members) {
    const entry = map.get(m.id)!;
    entry.net =
      entry.paid - entry.consumed + entry.transfersOut - entry.transfersIn;
    result.push(entry);
  }

  return result;
}
