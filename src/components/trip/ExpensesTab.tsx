'use client';

import { useMemo, useState } from 'react';
import {
  Download,
  Lock,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  formatMoney,
  type ExpenseCategory,
} from '@/lib/finance';
import { CATEGORY_LABELS, CategoryIcon } from '@/components/ui/ModeIcon';
import { useToast } from '@/components/ui/ToastProvider';
import type { ExpenseWithMeta, TripBundle } from './types';

export function ExpensesTab({
  bundle,
  onAddExpense,
  onEditExpense,
  onRefresh,
}: {
  bundle: TripBundle;
  onAddExpense: () => void;
  onEditExpense: (exp: ExpenseWithMeta) => void;
  onRefresh: () => Promise<void>;
}) {
  const { toast } = useToast();
  const { trip, members, stops, expenses, currentMember } = bundle;
  const isClosed = trip.status === 'closed';
  const isAdmin = currentMember.role === 'admin';

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<ExpenseCategory | 'all'>('all');
  const [payerFilter, setPayerFilter] = useState<string>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const memberNameMap = useMemo(
    () => new Map(members.map((m) => [m.id, m.displayName])),
    [members]
  );
  const stopNameMap = useMemo(
    () => new Map(stops.map((s) => [s.id, s.name])),
    [stops]
  );

  const filtered = useMemo(() => {
    return expenses.filter((e) => {
      if (catFilter !== 'all' && e.category !== catFilter) return false;
      if (payerFilter !== 'all' && e.paidBy !== payerFilter) return false;
      if (
        search.trim() &&
        !e.title.toLowerCase().includes(search.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [expenses, catFilter, payerFilter, search]);

  const fixedCosts = filtered.filter((e) => e.isFixedCost);
  const variableCosts = filtered.filter((e) => !e.isFixedCost);

  // Group variable expenses by date
  const groupedByDay = useMemo(() => {
    const map = new Map<string, ExpenseWithMeta[]>();
    for (const e of variableCosts) {
      const list = map.get(e.expenseDate) ?? [];
      list.push(e);
      map.set(e.expenseDate, list);
    }
    return [...map.entries()].sort(([a], [b]) => b.localeCompare(a));
  }, [variableCosts]);

  const handleDelete = async (expenseId: string) => {
    try {
      const res = await fetch(`/api/trips/${trip.id}/expenses/${expenseId}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not delete expense');
      toast('Expense deleted', 'success');
      setConfirmDeleteId(null);
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  // X8 Export CSV
  const exportCsv = () => {
    const rows = [
      ['Date', 'Title', 'Category', 'Amount', 'Currency', 'Paid By', 'Fixed Cost', 'Stop', 'Split Count'],
      ...expenses.map((e) => [
        e.expenseDate,
        `"${e.title.replace(/"/g, '""')}"`,
        e.category,
        (e.amount / 100).toFixed(2),
        trip.currency,
        `"${memberNameMap.get(e.paidBy) ?? ''}"`,
        e.isFixedCost ? 'Yes' : 'No',
        `"${e.stopId ? stopNameMap.get(e.stopId) ?? '' : ''}"`,
        String(e.splits.length),
      ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${trip.name.toLowerCase().replace(/\s+/g, '-')}-expenses.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Expenses exported as CSV', 'success');
  };

  const renderExpenseCard = (exp: ExpenseWithMeta) => {
    const canModify =
      !isClosed && (isAdmin || exp.createdBy === currentMember.userId);
    const hasForceInclude = exp.splits.some((s) => s.forceIncluded);

    return (
      <div
        key={exp.id}
        className="rounded-2xl bg-card border border-border p-4 shadow-2xs flex items-start justify-between gap-3"
      >
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div className="w-10 h-10 rounded-2xl bg-muted flex items-center justify-center text-[var(--primary)] shrink-0">
            <CategoryIcon category={exp.category} className="w-5 h-5" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h4 className="font-bold text-sm truncate">{exp.title}</h4>
              {exp.isFixedCost && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-[var(--primary)] dark:bg-indigo-950 dark:text-indigo-300">
                  Fixed
                </span>
              )}
              {hasForceInclude && (
                <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-50 text-[var(--accent)] dark:bg-orange-950">
                  <ShieldCheck className="w-3 h-3" />
                  Admin-included
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Paid by <strong className="text-foreground">{memberNameMap.get(exp.paidBy) ?? 'Unknown'}</strong> · Split{' '}
              {exp.splitType} among {exp.splits.length}
              {exp.stopId && stopNameMap.has(exp.stopId)
                ? ` · ${stopNameMap.get(exp.stopId)}`
                : ''}
            </p>
            {exp.originalAmount && exp.originalCurrency && (
              <p className="text-[11px] text-muted-foreground tabular-nums">
                Original: {formatMoney(exp.originalAmount, exp.originalCurrency)} @{' '}
                {exp.fxRate}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <span className="font-extrabold text-sm sm:text-base tabular-nums">
            {formatMoney(exp.amount, trip.currency)}
          </span>
          {canModify && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onEditExpense(exp)}
                aria-label={`Edit ${exp.title}`}
                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              {confirmDeleteId === exp.id ? (
                <button
                  type="button"
                  onClick={() => handleDelete(exp.id)}
                  className="px-2 py-1 rounded-lg bg-[var(--danger)] text-white text-[11px] font-bold cursor-pointer"
                >
                  Confirm
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(exp.id)}
                  aria-label={`Delete ${exp.title}`}
                  className="p-1.5 rounded-lg hover:bg-red-50 text-muted-foreground hover:text-[var(--danger)] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold">Expenses</h2>
          <p className="text-xs text-muted-foreground">
            {isClosed ? (
              <span className="inline-flex items-center gap-1 text-amber-600 font-semibold">
                <Lock className="w-3 h-3" /> Trip is closed — expense editing locked
              </span>
            ) : (
              'Splits always sum to the exact paise. Late joiners excluded automatically.'
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {expenses.length > 0 && (
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-card hover:bg-muted text-xs font-bold min-h-[38px] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
          )}
          {!isClosed && (
            <button
              type="button"
              onClick={onAddExpense}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-bold min-h-[38px] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Expense
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search expenses..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-border bg-card text-xs min-h-[38px]"
          />
        </div>

        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value as ExpenseCategory | 'all')}
          className="px-3 py-2 rounded-xl border border-border bg-card text-xs font-semibold min-h-[38px]"
        >
          <option value="all">All categories</option>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABELS[c]}
            </option>
          ))}
        </select>

        <select
          value={payerFilter}
          onChange={(e) => setPayerFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-border bg-card text-xs font-semibold min-h-[38px]"
        >
          <option value="all">All payers</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.displayName}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-card border border-dashed border-border p-10 text-center space-y-3">
          <p className="text-sm font-bold">No matching expenses</p>
          {!isClosed && (
            <button
              type="button"
              onClick={onAddExpense}
              className="px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-bold cursor-pointer"
            >
              Add first expense
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Planned & fixed costs section (FR-3.4) */}
          {fixedCosts.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--primary)] dark:text-indigo-300">
                Planned &amp; Fixed Costs ({fixedCosts.length})
              </h3>
              <div className="space-y-2">{fixedCosts.map(renderExpenseCard)}</div>
            </div>
          )}

          {/* Day-grouped variable expenses */}
          {groupedByDay.map(([date, list]) => {
            const daySum = list.reduce((a, b) => a + b.amount, 0);
            return (
              <div key={date} className="space-y-2.5">
                <div className="flex items-center justify-between text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
                  <span>{date}</span>
                  <span className="tabular-nums">{formatMoney(daySum, trip.currency)}</span>
                </div>
                <div className="space-y-2">{list.map(renderExpenseCard)}</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
