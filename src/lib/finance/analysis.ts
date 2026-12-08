import { computeBalances } from './balances';
import {
  EXPENSE_CATEGORIES,
  TRAVEL_MODES,
  type ExpenseCategory,
  type ExpenseRecord,
  type MemberRecord,
  type StopRecord,
  type TransferRecord,
  type TravelMode,
} from './types';

export interface CategoryBreakdownItem {
  category: ExpenseCategory;
  amount: number;
  percentage: number;
}

export interface DaySpendItem {
  date: string;
  amount: number;
}

export interface MemberSpendSummary {
  memberId: string;
  displayName: string;
  paid: number;
  consumed: number;
  net: number;
}

export interface StopSpendItem {
  stopId: string | null;
  stopName: string;
  amount: number;
}

export interface ModeCostItem {
  mode: TravelMode;
  amount: number;
}

export interface TripAnalysis {
  totalCost: number;
  averagePerDay: number;
  totalDays: number;
  categoryBreakdown: CategoryBreakdownItem[];
  dayWiseTrend: DaySpendItem[];
  paidVsConsumed: MemberSpendSummary[];
  spendByStop: StopSpendItem[];
  costByTravelMode: ModeCostItem[];
}

function enumerateDateRange(startDate: string, endDate: string): string[] {
  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return [];
  }
  const dates: string[] = [];
  const cursor = new Date(start);
  let safety = 0;
  while (cursor <= end && safety < 366) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    safety++;
  }
  return dates;
}

/**
 * Section 8.5 + X16 Analysis outputs.
 * Transfers are strictly excluded from spend totals, categories, and day-wise charts.
 */
export function computeTripAnalysis(params: {
  members: MemberRecord[];
  expenses: ExpenseRecord[];
  transfers?: TransferRecord[];
  stops?: StopRecord[];
  startDate: string;
  endDate: string;
}): TripAnalysis {
  const {
    members,
    expenses,
    transfers = [],
    stops = [],
    startDate,
    endDate,
  } = params;

  const activeExpenses = expenses.filter((e) => !e.deletedAt);
  const totalCost = activeExpenses.reduce((acc, e) => acc + e.amount, 0);

  // Category breakdown
  const catTotals = new Map<ExpenseCategory, number>();
  for (const cat of EXPENSE_CATEGORIES) {
    catTotals.set(cat, 0);
  }
  for (const exp of activeExpenses) {
    catTotals.set(exp.category, (catTotals.get(exp.category) ?? 0) + exp.amount);
  }

  const categoryBreakdown: CategoryBreakdownItem[] = EXPENSE_CATEGORIES.map(
    (category) => {
      const amount = catTotals.get(category) ?? 0;
      return {
        category,
        amount,
        percentage:
          totalCost > 0 ? Math.round((amount / totalCost) * 1000) / 10 : 0,
      };
    }
  );

  // Day-wise trend (include 0 days across trip range, plus any out-of-range dates if fixed costs occurred earlier)
  const dayMap = new Map<string, number>();
  const rangeDates = enumerateDateRange(startDate, endDate);
  for (const d of rangeDates) {
    dayMap.set(d, 0);
  }
  for (const exp of activeExpenses) {
    dayMap.set(exp.expenseDate, (dayMap.get(exp.expenseDate) ?? 0) + exp.amount);
  }
  const dayWiseTrend: DaySpendItem[] = [...dayMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, amount]) => ({ date, amount }));

  // Paid vs Consumed (balances include transfers for net, paid & consumed are pure expense metrics)
  const balances = computeBalances(members, activeExpenses, transfers);
  const balanceMap = new Map(balances.map((b) => [b.memberId, b]));
  const paidVsConsumed: MemberSpendSummary[] = members.map((m) => {
    const b = balanceMap.get(m.id)!;
    return {
      memberId: m.id,
      displayName: m.displayName,
      paid: b.paid,
      consumed: b.consumed,
      net: b.net,
    };
  });

  // X16: Spend by stop & cost by travel mode
  const stopMap = new Map(stops.map((s) => [s.id, s]));
  const stopSpendMap = new Map<string | null, number>();
  for (const s of stops) {
    stopSpendMap.set(s.id, 0);
  }
  const modeSpendMap = new Map<TravelMode, number>();
  for (const mode of TRAVEL_MODES) {
    modeSpendMap.set(mode, 0);
  }

  for (const exp of activeExpenses) {
    const key = exp.stopId && stopMap.has(exp.stopId) ? exp.stopId : null;
    stopSpendMap.set(key, (stopSpendMap.get(key) ?? 0) + exp.amount);

    if (exp.category === 'transport' && key) {
      const linkedStop = stopMap.get(key);
      if (linkedStop?.modeToNext) {
        modeSpendMap.set(
          linkedStop.modeToNext,
          (modeSpendMap.get(linkedStop.modeToNext) ?? 0) + exp.amount
        );
      }
    }
  }

  const spendByStop: StopSpendItem[] = [
    ...stops.map((s) => ({
      stopId: s.id,
      stopName: s.name,
      amount: stopSpendMap.get(s.id) ?? 0,
    })),
    ...(stopSpendMap.has(null) && (stopSpendMap.get(null) ?? 0) > 0
      ? [
          {
            stopId: null,
            stopName: 'General / Unlinked',
            amount: stopSpendMap.get(null) ?? 0,
          },
        ]
      : []),
  ];

  const costByTravelMode: ModeCostItem[] = TRAVEL_MODES.map((mode) => ({
    mode,
    amount: modeSpendMap.get(mode) ?? 0,
  })).filter((item) => item.amount > 0);

  const totalDays = Math.max(rangeDates.length, 1);
  const averagePerDay = Math.round(totalCost / totalDays);

  return {
    totalCost,
    averagePerDay,
    totalDays,
    categoryBreakdown,
    dayWiseTrend,
    paidVsConsumed,
    spendByStop,
    costByTravelMode,
  };
}
