import type { ExpenseSplitRow } from './types';

export interface EqualSplitParticipant {
  memberId: string;
  joinedAt: string;
  forceIncluded?: boolean;
}

export interface ExactSplitEntry {
  memberId: string;
  share: number;
  forceIncluded?: boolean;
}

export interface PercentageSplitEntry {
  memberId: string;
  joinedAt: string;
  percentage: number;
  forceIncluded?: boolean;
}

export interface SharesSplitEntry {
  memberId: string;
  joinedAt: string;
  weight: number;
  forceIncluded?: boolean;
}

function assertPositiveMinorTotal(totalMinor: number): void {
  if (!Number.isInteger(totalMinor) || totalMinor <= 0) {
    throw new Error('Expense total must be a positive integer in minor units.');
  }
}

function sortDeterministic<T extends { memberId: string; joinedAt: string }>(
  items: T[]
): T[] {
  return [...items].sort((a, b) => {
    const tA = Date.parse(a.joinedAt);
    const tB = Date.parse(b.joinedAt);
    if (!Number.isNaN(tA) && !Number.isNaN(tB) && tA !== tB) {
      return tA - tB;
    }
    if (a.joinedAt !== b.joinedAt) {
      return a.joinedAt.localeCompare(b.joinedAt);
    }
    return a.memberId.localeCompare(b.memberId);
  });
}

/**
 * Equal split using the largest-remainder method.
 * Deterministic tie-breaking: sorted by joinedAt ascending, then memberId ascending.
 * Guarantee: sum(shares) === totalMinor always.
 */
export function computeEqualSplit(
  totalMinor: number,
  participants: EqualSplitParticipant[]
): ExpenseSplitRow[] {
  assertPositiveMinorTotal(totalMinor);
  if (participants.length === 0) {
    throw new Error('At least one participant is required for a split.');
  }

  const uniqueIds = new Set(participants.map((p) => p.memberId));
  if (uniqueIds.size !== participants.length) {
    throw new Error('Duplicate participant in split.');
  }

  const sorted = sortDeterministic(participants);
  const n = sorted.length;
  const base = Math.floor(totalMinor / n);
  const remainder = totalMinor - base * n;

  return sorted.map((p, idx) => ({
    memberId: p.memberId,
    share: base + (idx < remainder ? 1 : 0),
    forceIncluded: Boolean(p.forceIncluded),
  }));
}

export interface ExactSplitValidationResult {
  valid: boolean;
  remaining: number; // positive means left to assign, negative means over-assigned
  error?: string;
  splits: ExpenseSplitRow[];
}

/**
 * Exact split validation: shares must be non-negative integers summing exactly to totalMinor.
 */
export function validateExactSplit(
  totalMinor: number,
  entries: ExactSplitEntry[]
): ExactSplitValidationResult {
  assertPositiveMinorTotal(totalMinor);
  if (entries.length === 0) {
    return {
      valid: false,
      remaining: totalMinor,
      error: 'At least one participant is required.',
      splits: [],
    };
  }

  let sum = 0;
  for (const e of entries) {
    if (!Number.isInteger(e.share) || e.share < 0) {
      return {
        valid: false,
        remaining: totalMinor - sum,
        error: 'Each share must be a non-negative integer in minor units.',
        splits: [],
      };
    }
    sum += e.share;
  }

  const remaining = totalMinor - sum;
  if (remaining !== 0) {
    return {
      valid: false,
      remaining,
      error:
        remaining > 0
          ? `${remaining} minor units left to assign.`
          : `${Math.abs(remaining)} minor units over the total.`,
      splits: [],
    };
  }

  return {
    valid: true,
    remaining: 0,
    splits: entries.map((e) => ({
      memberId: e.memberId,
      share: e.share,
      forceIncluded: Boolean(e.forceIncluded),
    })),
  };
}

/**
 * Largest-remainder allocation given positive weights (used for both percentage & shares splits).
 */
function allocateByWeights<T extends { memberId: string; joinedAt: string; forceIncluded?: boolean }>(
  totalMinor: number,
  entries: T[],
  getWeight: (entry: T) => number
): ExpenseSplitRow[] {
  assertPositiveMinorTotal(totalMinor);
  if (entries.length === 0) {
    throw new Error('At least one participant is required.');
  }

  const sorted = sortDeterministic(entries);
  const weights = sorted.map(getWeight);
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);
  if (totalWeight <= 0) {
    throw new Error('Total weight must be greater than zero.');
  }

  const provisional = sorted.map((entry, idx) => {
    const w = weights[idx];
    if (w < 0) {
      throw new Error('Weights cannot be negative.');
    }
    const exact = (totalMinor * w) / totalWeight;
    const floorShare = Math.floor(exact);
    return {
      entry,
      floorShare,
      remainder: exact - floorShare,
      orderIndex: idx,
    };
  });

  const floorSum = provisional.reduce((acc, p) => acc + p.floorShare, 0);
  const leftover = totalMinor - floorSum;

  const ranked = [...provisional].sort((a, b) => {
    const diff = b.remainder - a.remainder;
    if (Math.abs(diff) > 1e-12) {
      return diff;
    }
    return a.orderIndex - b.orderIndex;
  });

  const extraMap = new Set<string>();
  for (let i = 0; i < leftover; i++) {
    extraMap.add(ranked[i].entry.memberId);
  }

  return provisional.map((p) => ({
    memberId: p.entry.memberId,
    share: p.floorShare + (extraMap.has(p.entry.memberId) ? 1 : 0),
    forceIncluded: Boolean(p.entry.forceIncluded),
  }));
}

export function computePercentageSplit(
  totalMinor: number,
  entries: PercentageSplitEntry[]
): ExpenseSplitRow[] {
  const sumPct = entries.reduce((acc, e) => acc + e.percentage, 0);
  if (Math.abs(sumPct - 100) > 0.01) {
    throw new Error('Percentages must sum to 100%.');
  }
  return allocateByWeights(totalMinor, entries, (e) => e.percentage);
}

export function computeSharesSplit(
  totalMinor: number,
  entries: SharesSplitEntry[]
): ExpenseSplitRow[] {
  if (entries.some((e) => e.weight < 0)) {
    throw new Error('Shares cannot be negative.');
  }
  return allocateByWeights(totalMinor, entries, (e) => e.weight);
}
