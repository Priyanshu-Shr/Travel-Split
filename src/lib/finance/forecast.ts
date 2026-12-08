import type { ExpenseCategory, ExpenseRecord } from './types';

export interface BudgetForecastResult {
  totalSpend: number;
  variableSpendToDate: number;
  fixedCostsTotal: number;
  daysElapsed: number;
  totalDays: number;
  projectedTotalSpend: number;
  budget: number | null;
  alertLevel: 'none' | 'amber' | 'red';
  percentUsed: number | null;
  categoryStatus: {
    category: ExpenseCategory;
    spent: number;
    budget: number;
    percentUsed: number;
    overBudget: boolean;
  }[];
}

function diffDaysInclusive(startDate: string, endDate: string): number {
  const s = new Date(`${startDate}T00:00:00Z`).getTime();
  const e = new Date(`${endDate}T00:00:00Z`).getTime();
  return Math.floor((e - s) / 86_400_000) + 1;
}

/**
 * X17 – Budget and forecast.
 * Excludes fixed costs from the daily variable run-rate to avoid overstating forecast.
 * Handles day 0 cleanly without dividing by zero.
 */
export function computeBudgetForecast(params: {
  expenses: ExpenseRecord[];
  startDate: string;
  endDate: string;
  todayDate: string;
  budget: number | null;
  categoryBudgets?: Partial<Record<ExpenseCategory, number>>;
}): BudgetForecastResult {
  const {
    expenses,
    startDate,
    endDate,
    todayDate,
    budget,
    categoryBudgets = {},
  } = params;

  const active = expenses.filter((e) => !e.deletedAt);
  const totalDays = Math.max(diffDaysInclusive(startDate, endDate), 1);

  let daysElapsed = 0;
  if (todayDate >= startDate) {
    daysElapsed = Math.min(diffDaysInclusive(startDate, todayDate), totalDays);
  }

  let totalSpend = 0;
  let variableSpendToDate = 0;
  let fixedCostsTotal = 0;

  for (const exp of active) {
    totalSpend += exp.amount;
    if (exp.isFixedCost) {
      fixedCostsTotal += exp.amount;
    } else if (exp.expenseDate <= todayDate || todayDate > endDate) {
      variableSpendToDate += exp.amount;
    }
  }

  // Forecast formula: variable run-rate extrapolated across totalDays + fixedCosts
  const projectedVariable =
    daysElapsed === 0
      ? 0
      : Math.round((variableSpendToDate / daysElapsed) * totalDays);
  const projectedTotalSpend = projectedVariable + fixedCostsTotal;

  let alertLevel: 'none' | 'amber' | 'red' = 'none';
  let percentUsed: number | null = null;
  if (budget !== null && budget > 0) {
    percentUsed = Math.round((totalSpend / budget) * 1000) / 10;
    if (totalSpend > budget * 0.9) {
      alertLevel = 'red';
    } else if (projectedTotalSpend > budget) {
      alertLevel = 'amber';
    }
  }

  const categoryStatus = (
    Object.entries(categoryBudgets) as [ExpenseCategory, number][]
  )
    .filter(([, amt]) => typeof amt === 'number' && amt > 0)
    .map(([category, catBudget]) => {
      const spent = active
        .filter((e) => e.category === category)
        .reduce((acc, e) => acc + e.amount, 0);
      return {
        category,
        spent,
        budget: catBudget,
        percentUsed: Math.round((spent / catBudget) * 1000) / 10,
        overBudget: spent > catBudget,
      };
    });

  return {
    totalSpend,
    variableSpendToDate,
    fixedCostsTotal,
    daysElapsed,
    totalDays,
    projectedTotalSpend,
    budget,
    alertLevel,
    percentUsed,
    categoryStatus,
  };
}
