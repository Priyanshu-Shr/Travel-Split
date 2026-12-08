import type { MemberBalance, SettlementPayment } from './types';

function greedyWithExactMatch(
  balances: { memberId: string; net: number }[]
): SettlementPayment[] {
  const creditors = balances
    .filter((b) => b.net > 0)
    .map((b) => ({ memberId: b.memberId, amount: b.net }));
  const debtors = balances
    .filter((b) => b.net < 0)
    .map((b) => ({ memberId: b.memberId, amount: -b.net }));

  const payments: SettlementPayment[] = [];

  // Exact-match pass: settle identical debtor/creditor pairs in 1 transaction
  let matched = true;
  while (matched) {
    matched = false;
    debtors.sort((a, b) => b.amount - a.amount || a.memberId.localeCompare(b.memberId));
    creditors.sort((a, b) => b.amount - a.amount || a.memberId.localeCompare(b.memberId));

    for (let i = 0; i < debtors.length; i++) {
      const d = debtors[i];
      if (d.amount === 0) continue;
      const cIdx = creditors.findIndex((c) => c.amount === d.amount);
      if (cIdx !== -1) {
        const c = creditors[cIdx];
        payments.push({
          from: d.memberId,
          to: c.memberId,
          amount: d.amount,
        });
        debtors.splice(i, 1);
        creditors.splice(cIdx, 1);
        matched = true;
        break;
      }
    }
  }

  // Greedy pass: largest debtor pays largest creditor
  while (debtors.length > 0 && creditors.length > 0) {
    debtors.sort((a, b) => b.amount - a.amount || a.memberId.localeCompare(b.memberId));
    creditors.sort((a, b) => b.amount - a.amount || a.memberId.localeCompare(b.memberId));

    const d = debtors[0];
    const c = creditors[0];
    const transfer = Math.min(d.amount, c.amount);

    if (transfer > 0) {
      payments.push({
        from: d.memberId,
        to: c.memberId,
        amount: transfer,
      });
    }

    d.amount -= transfer;
    c.amount -= transfer;

    if (d.amount === 0) debtors.shift();
    if (c.amount === 0) creditors.shift();
  }

  return payments;
}

/**
 * Section 8.4 Settlement (debt simplification):
 * - Drops zero nets.
 * - For <= 12 non-zero members, uses bitmask DP to partition into the maximum
 *   number of zero-sum subgroups (minimising total transactions globally).
 * - Falls back to exact-match + greedy for > 12 non-zero members.
 */
export function computeSettlement(
  balances: Pick<MemberBalance, 'memberId' | 'net'>[]
): SettlementPayment[] {
  const nonZero = balances
    .filter((b) => b.net !== 0)
    .map((b) => ({ memberId: b.memberId, net: b.net }));

  if (nonZero.length <= 1) {
    return [];
  }

  const totalNet = nonZero.reduce((acc, b) => acc + b.net, 0);
  if (totalNet !== 0) {
    throw new Error(`Net balances must sum to 0, got ${totalNet}`);
  }

  // Bitmask DP for up to 12 non-zero members (4096 masks)
  if (nonZero.length <= 12) {
    const m = nonZero.length;
    const totalMasks = 1 << m;
    const subsetSum = new Int32Array(totalMasks);
    const dp = new Int16Array(totalMasks);
    const splitChoice = new Int32Array(totalMasks);

    for (let mask = 1; mask < totalMasks; mask++) {
      const lsb = mask & -mask;
      const bitIdx = Math.clz32(lsb) ^ 31;
      subsetSum[mask] = subsetSum[mask ^ lsb] + nonZero[bitIdx].net;
    }

    for (let mask = 1; mask < totalMasks; mask++) {
      if (subsetSum[mask] !== 0) continue;
      dp[mask] = 1;
      splitChoice[mask] = mask;

      // Enumerate proper submasks
      for (let sub = (mask - 1) & mask; sub > 0; sub = (sub - 1) & mask) {
        const rest = mask ^ sub;
        if (sub < rest) continue; // symmetry break
        if (dp[sub] > 0 && dp[rest] > 0) {
          const candidate = dp[sub] + dp[rest];
          if (candidate > dp[mask]) {
            dp[mask] = candidate;
            splitChoice[mask] = sub;
          }
        }
      }
    }

    const extractGroups = (mask: number): number[] => {
      if (mask === 0) return [];
      const choice = splitChoice[mask];
      if (choice === mask || choice === 0) {
        return [mask];
      }
      return [...extractGroups(choice), ...extractGroups(mask ^ choice)];
    };

    const groups = extractGroups(totalMasks - 1);
    const payments: SettlementPayment[] = [];
    for (const gMask of groups) {
      const groupItems: { memberId: string; net: number }[] = [];
      for (let i = 0; i < m; i++) {
        if (gMask & (1 << i)) {
          groupItems.push(nonZero[i]);
        }
      }
      payments.push(...greedyWithExactMatch(groupItems));
    }

    return payments.sort(
      (a, b) =>
        b.amount - a.amount ||
        a.from.localeCompare(b.from) ||
        a.to.localeCompare(b.to)
    );
  }

  return greedyWithExactMatch(nonZero).sort(
    (a, b) =>
      b.amount - a.amount ||
      a.from.localeCompare(b.from) ||
      a.to.localeCompare(b.to)
  );
}
