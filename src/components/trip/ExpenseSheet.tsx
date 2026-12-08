'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Globe,
  Info,
  Loader2,
  Lock,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  checkMemberEligibility,
  computeEqualSplit,
  computePercentageSplit,
  computeSharesSplit,
  convertToBaseMinor,
  EXPENSE_CATEGORIES,
  formatMoney,
  parseMajorToMinor,
  toDateInTimezone,
  validateExactSplit,
  type ExpenseCategory,
  type SplitType,
} from '@/lib/finance';
import { CATEGORY_LABELS, CategoryIcon } from '@/components/ui/ModeIcon';
import { useToast } from '@/components/ui/ToastProvider';
import type { ExpenseWithMeta, TripBundle } from './types';

export function ExpenseSheet({
  bundle,
  editingExpense,
  onClose,
  onSaved,
}: {
  bundle: TripBundle;
  editingExpense: ExpenseWithMeta | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { toast } = useToast();
  const { trip, members, stops, currentMember } = bundle;
  const isAdmin = currentMember.role === 'admin';

  const defaultDate = useMemo(() => {
    if (editingExpense) return editingExpense.expenseDate;
    const today = toDateInTimezone(new Date().toISOString(), trip.timezone);
    if (today >= trip.startDate && today <= trip.endDate) return today;
    return trip.startDate;
  }, [editingExpense, trip]);

  const [title, setTitle] = useState(editingExpense?.title ?? '');
  const [amountMajor, setAmountMajor] = useState(
    editingExpense ? String(editingExpense.amount / 100) : ''
  );
  const [category, setCategory] = useState<ExpenseCategory>(
    editingExpense?.category ?? 'food'
  );
  const [expenseDate, setExpenseDate] = useState(defaultDate);
  const [paidBy, setPaidBy] = useState(
    editingExpense?.paidBy ?? currentMember.id
  );
  const [isFixedCost, setIsFixedCost] = useState(
    editingExpense?.isFixedCost ?? false
  );
  const [stopId, setStopId] = useState<string>(
    editingExpense?.stopId ?? ''
  );
  const [splitType, setSplitType] = useState<SplitType>(
    editingExpense?.splitType ?? 'equal'
  );
  const [notes, setNotes] = useState(editingExpense?.notes ?? '');

  // X19 Foreign currency
  const [useFx, setUseFx] = useState(Boolean(editingExpense?.originalCurrency));
  const [fxCurrency, setFxCurrency] = useState(
    editingExpense?.originalCurrency ?? 'USD'
  );
  const [fxOriginalMajor, setFxOriginalMajor] = useState(
    editingExpense?.originalAmount
      ? String(editingExpense.originalAmount / 100)
      : ''
  );
  const [fxRateStr, setFxRateStr] = useState(
    editingExpense?.fxRate ? String(editingExpense.fxRate) : ''
  );
  const [fxNotice, setFxNotice] = useState('');
  const [fetchingFx, setFetchingFx] = useState(false);

  // Selected member IDs & per-member exact/pct/share inputs
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    if (editingExpense) {
      return editingExpense.splits.map((s) => s.memberId);
    }
    return members
      .filter((m) => checkMemberEligibility(m, defaultDate, trip.timezone).eligible)
      .map((m) => m.id);
  });

  const [exactMajorMap, setExactMajorMap] = useState<Record<string, string>>(() => {
    if (!editingExpense) return {};
    const m: Record<string, string> = {};
    for (const sp of editingExpense.splits) {
      m[sp.memberId] = String(sp.share / 100);
    }
    return m;
  });

  const [pctMap, setPctMap] = useState<Record<string, string>>({});
  const [weightMap, setWeightMap] = useState<Record<string, string>>({});

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [conflictMsg, setConflictMsg] = useState('');

  // Auto-default stop based on date window when creating new expense
  useEffect(() => {
    if (editingExpense) return;
    const matched = stops.find((s) => {
      if (!s.arrivalAt || !s.departureAt) return false;
      const a = toDateInTimezone(s.arrivalAt, trip.timezone);
      const d = toDateInTimezone(s.departureAt, trip.timezone);
      return expenseDate >= a && expenseDate <= d;
    });
    if (matched) {
      setStopId(matched.id);
    }
  }, [expenseDate, stops, editingExpense, trip.timezone]);

  // When expenseDate changes on a new expense, update default eligible selection
  const handleDateChange = (nextDate: string) => {
    setExpenseDate(nextDate);
    if (!editingExpense) {
      setSelectedIds(
        members
          .filter((m) => checkMemberEligibility(m, nextDate, trip.timezone).eligible)
          .map((m) => m.id)
      );
    }
  };

  const eligibilityMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof checkMemberEligibility>>();
    for (const m of members) {
      map.set(m.id, checkMemberEligibility(m, expenseDate, trip.timezone));
    }
    return map;
  }, [members, expenseDate, trip.timezone]);

  const eligibleMembers = members.filter((m) => eligibilityMap.get(m.id)?.eligible);
  const ineligibleMembers = members.filter((m) => !eligibilityMap.get(m.id)?.eligible);

  // Compute total in integer minor units
  const totalMinor = useMemo(() => {
    if (useFx) {
      const orig = Number(fxOriginalMajor);
      const rate = Number(fxRateStr);
      if (Number.isFinite(orig) && orig > 0 && Number.isFinite(rate) && rate > 0) {
        return convertToBaseMinor(Math.round(orig * 100), rate);
      }
      return 0;
    }
    try {
      return amountMajor.trim() ? parseMajorToMinor(amountMajor) : 0;
    } catch {
      return 0;
    }
  }, [useFx, fxOriginalMajor, fxRateStr, amountMajor]);

  // Compute live split preview & validation
  const splitPreview = useMemo(() => {
    if (totalMinor <= 0 || selectedIds.length === 0) {
      return { valid: false, splits: [], remaining: totalMinor, error: '' };
    }
    const chosen = members.filter((m) => selectedIds.includes(m.id));
    if (splitType === 'equal') {
      const splits = computeEqualSplit(
        totalMinor,
        chosen.map((m) => ({
          memberId: m.id,
          joinedAt: m.joinedAt,
          forceIncluded: !eligibilityMap.get(m.id)?.eligible,
        }))
      );
      return { valid: true, splits, remaining: 0, error: '' };
    }

    if (splitType === 'exact') {
      const entries = chosen.map((m) => {
        let share = 0;
        try {
          share = exactMajorMap[m.id]?.trim()
            ? parseMajorToMinor(exactMajorMap[m.id])
            : 0;
        } catch {
          share = -1;
        }
        return {
          memberId: m.id,
          share,
          forceIncluded: !eligibilityMap.get(m.id)?.eligible,
        };
      });
      const res = validateExactSplit(totalMinor, entries);
      return {
        valid: res.valid,
        splits: res.splits,
        remaining: res.remaining,
        error: res.error ?? '',
      };
    }

    if (splitType === 'percentage') {
      try {
        const defaultPct = (100 / chosen.length).toFixed(2);
        const splits = computePercentageSplit(
          totalMinor,
          chosen.map((m) => ({
            memberId: m.id,
            joinedAt: m.joinedAt,
            percentage: Number(pctMap[m.id] ?? defaultPct),
            forceIncluded: !eligibilityMap.get(m.id)?.eligible,
          }))
        );
        return { valid: true, splits, remaining: 0, error: '' };
      } catch (err) {
        return {
          valid: false,
          splits: [],
          remaining: 0,
          error: err instanceof Error ? err.message : 'Invalid percentages',
        };
      }
    }

    try {
      const splits = computeSharesSplit(
        totalMinor,
        chosen.map((m) => ({
          memberId: m.id,
          joinedAt: m.joinedAt,
          weight: Number(weightMap[m.id] ?? 1),
          forceIncluded: !eligibilityMap.get(m.id)?.eligible,
        }))
      );
      return { valid: true, splits, remaining: 0, error: '' };
    } catch (err) {
      return {
        valid: false,
        splits: [],
        remaining: 0,
        error: err instanceof Error ? err.message : 'Invalid shares',
      };
    }
  }, [
    totalMinor,
    selectedIds,
    members,
    splitType,
    exactMajorMap,
    pctMap,
    weightMap,
    eligibilityMap,
  ]);

  const toggleMember = (memberId: string, eligible: boolean) => {
    if (!eligible && !isAdmin) return;
    setSelectedIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId]
    );
  };

  const fetchFxRate = async () => {
    setFetchingFx(true);
    setFxNotice('');
    try {
      const res = await fetch(
        `/api/fx?from=${encodeURIComponent(fxCurrency)}&to=${encodeURIComponent(trip.currency)}`
      );
      const data = await res.json();
      if (data.rate) {
        setFxRateStr(String(data.rate));
      } else {
        setFxNotice(data.message || 'Enter exchange rate manually.');
      }
    } catch {
      setFxNotice('Live FX rate unavailable — enter exchange rate manually.');
    } finally {
      setFetchingFx(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Please enter a title.');
      return;
    }
    if (totalMinor <= 0) {
      setError('Please enter an amount greater than 0.');
      return;
    }
    if (!splitPreview.valid) {
      setError(splitPreview.error || 'Please fix the split amounts.');
      return;
    }

    setSaving(true);
    setError('');
    setConflictMsg('');

    try {
      const payload = {
        ...(editingExpense ? { version: editingExpense.version } : {}),
        title: title.trim(),
        amount: totalMinor,
        category,
        expenseDate,
        paidBy,
        splitType,
        isFixedCost,
        stopId: stopId || null,
        notes: notes.trim() || null,
        originalAmount: useFx ? Math.round(Number(fxOriginalMajor) * 100) : null,
        originalCurrency: useFx ? fxCurrency : null,
        fxRate: useFx ? Number(fxRateStr) : null,
        splits: splitPreview.splits,
      };

      const url = editingExpense
        ? `/api/trips/${trip.id}/expenses/${editingExpense.id}`
        : `/api/trips/${trip.id}/expenses`;

      const res = await fetch(url, {
        method: editingExpense ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (res.status === 409) {
        setConflictMsg(data.error || 'Someone just changed this – review and retry');
        await onSaved();
        setSaving(false);
        return;
      }

      if (!res.ok) {
        throw new Error(data.error || 'Could not save expense');
      }

      toast(editingExpense ? 'Expense updated!' : 'Expense added!', 'success');
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save expense');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-card border border-border p-5 sm:p-6 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between sticky top-0 bg-card pb-2 border-b border-border/60 z-10">
          <h3 className="text-lg font-extrabold">
            {editingExpense ? 'Edit Expense' : 'Quick Add Expense'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-muted cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {conflictMsg && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 text-xs font-bold text-amber-800 dark:text-amber-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{conflictMsg}</span>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 text-xs font-semibold text-[var(--danger)]">
            {error}
          </div>
        )}

        {/* Amount + X19 FX toggle */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label htmlFor="exp-amount" className="text-xs font-bold uppercase text-muted-foreground">
              Amount ({trip.currency})
            </label>
            <button
              type="button"
              onClick={() => setUseFx((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-bold text-[var(--primary)] hover:underline cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              {useFx ? 'Use base currency' : 'Foreign currency'}
            </button>
          </div>

          {!useFx ? (
            <input
              id="exp-amount"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              value={amountMajor}
              onChange={(e) => setAmountMajor(e.target.value)}
              placeholder="0.00"
              autoFocus
              required
              className="w-full px-4 py-3 rounded-2xl border border-border bg-background text-2xl font-extrabold tabular-nums focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
            />
          ) : (
            <div className="rounded-2xl bg-muted/60 p-3 space-y-2.5">
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={fxCurrency}
                  onChange={(e) => setFxCurrency(e.target.value)}
                  className="px-2.5 py-2 rounded-xl border border-border bg-card text-xs font-bold"
                >
                  {['USD', 'EUR', 'GBP', 'THB', 'AED', 'SGD', 'JPY'].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.01"
                  value={fxOriginalMajor}
                  onChange={(e) => setFxOriginalMajor(e.target.value)}
                  placeholder="Amount"
                  className="col-span-2 px-3 py-2 rounded-xl border border-border bg-card text-sm font-bold tabular-nums"
                />
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.0001"
                  value={fxRateStr}
                  onChange={(e) => setFxRateStr(e.target.value)}
                  placeholder={`Rate (1 ${fxCurrency} = ? ${trip.currency})`}
                  className="flex-1 px-3 py-2 rounded-xl border border-border bg-card text-xs tabular-nums"
                />
                <button
                  type="button"
                  onClick={fetchFxRate}
                  disabled={fetchingFx}
                  className="px-3 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-bold cursor-pointer"
                >
                  {fetchingFx ? '...' : 'Fetch Rate'}
                </button>
              </div>
              {fxNotice && <p className="text-[11px] text-amber-700 dark:text-amber-300">{fxNotice}</p>}
              {totalMinor > 0 && (
                <p className="text-xs font-bold">
                  Locked base amount: <span className="tabular-nums">{formatMoney(totalMinor, trip.currency)}</span>
                </p>
              )}
            </div>
          )}
        </div>

        {/* Title */}
        <div className="space-y-1">
          <label htmlFor="exp-title" className="text-xs font-bold uppercase text-muted-foreground">
            Title
          </label>
          <input
            id="exp-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Dinner in Jaipur"
            required
            className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm min-h-[44px]"
          />
        </div>

        {/* Category chips */}
        <div className="space-y-1.5">
          <span className="text-xs font-bold uppercase text-muted-foreground block">Category</span>
          <div className="flex flex-wrap gap-1.5">
            {EXPENSE_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold min-h-[36px] cursor-pointer transition-colors ${
                  category === cat
                    ? 'bg-[var(--primary)] text-white'
                    : 'bg-muted hover:bg-muted/80 text-foreground'
                }`}
              >
                <CategoryIcon category={cat} className="w-3.5 h-3.5" />
                {CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>
        </div>

        {/* Payer & Date */}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor="exp-payer" className="text-xs font-bold uppercase text-muted-foreground">
              Paid By
            </label>
            <select
              id="exp-payer"
              value={paidBy}
              onChange={(e) => setPaidBy(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-border bg-background text-sm min-h-[42px]"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.displayName} {m.id === currentMember.id ? '(You)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="exp-date" className="text-xs font-bold uppercase text-muted-foreground">
              Date
            </label>
            <input
              id="exp-date"
              type="date"
              value={expenseDate}
              onChange={(e) => handleDateChange(e.target.value)}
              required
              className="w-full px-3 py-2.5 rounded-xl border border-border bg-background text-sm min-h-[42px]"
            />
          </div>
        </div>

        {/* Linked Stop (X16) & Fixed Cost toggle (FR-3.4) */}
        <div className="grid sm:grid-cols-2 gap-3 items-center">
          <div className="space-y-1">
            <label htmlFor="exp-stop" className="text-xs font-bold uppercase text-muted-foreground">
              Linked Stop (optional)
            </label>
            <select
              id="exp-stop"
              value={stopId}
              onChange={(e) => setStopId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs min-h-[40px]"
            >
              <option value="">General / Unlinked</option>
              {stops.map((s) => (
                <option key={s.id} value={s.id}>
                  #{s.position} {s.name}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-center gap-2.5 p-2.5 rounded-xl border border-border bg-muted/40 cursor-pointer mt-4 sm:mt-5">
            <input
              type="checkbox"
              checked={isFixedCost}
              onChange={(e) => setIsFixedCost(e.target.checked)}
              className="w-4 h-4 accent-[var(--primary)]"
            />
            <span className="text-xs font-semibold">Fixed / pre-booked cost</span>
          </label>
        </div>

        {/* Split Type */}
        <div className="space-y-2">
          <span className="text-xs font-bold uppercase text-muted-foreground block">Split Type</span>
          <div className="grid grid-cols-4 gap-1.5 p-1 rounded-2xl bg-muted">
            {(
              [
                { id: 'equal', label: 'Equal' },
                { id: 'exact', label: 'Exact' },
                { id: 'percentage', label: '%' },
                { id: 'shares', label: 'Shares' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSplitType(t.id)}
                className={`py-2 rounded-xl text-xs font-bold cursor-pointer ${
                  splitType === t.id ? 'bg-card shadow-xs text-foreground' : 'text-muted-foreground'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Participants & Late-joiner Eligibility */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-muted-foreground">
              Split Among ({selectedIds.length})
            </span>
            <span
              title="By default, only members who had joined on or before the expense date (and hadn't left) are included. Only an Admin can force-include ineligible members."
              className="inline-flex items-center gap-1 text-[11px] text-muted-foreground cursor-help"
            >
              <Info className="w-3.5 h-3.5 text-[var(--primary)]" />
              Eligibility rule
            </span>
          </div>

          <div className="space-y-1.5">
            {eligibleMembers.map((m) => {
              const checked = selectedIds.includes(m.id);
              const previewShare =
                splitPreview.splits.find((s) => s.memberId === m.id)?.share ?? 0;

              return (
                <div
                  key={m.id}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border ${
                    checked ? 'border-[var(--primary)]/40 bg-indigo-50/40 dark:bg-indigo-950/20' : 'border-border bg-background'
                  }`}
                >
                  <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-h-[32px]">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleMember(m.id, true)}
                      className="w-4 h-4 accent-[var(--primary)]"
                    />
                    <span className="text-sm font-semibold">{m.displayName}</span>
                  </label>

                  {checked && splitType === 'equal' && totalMinor > 0 && (
                    <span className="text-xs font-bold tabular-nums text-muted-foreground">
                      {formatMoney(previewShare, trip.currency)}
                    </span>
                  )}

                  {checked && splitType === 'exact' && (
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={exactMajorMap[m.id] ?? ''}
                      onChange={(e) =>
                        setExactMajorMap((prev) => ({ ...prev, [m.id]: e.target.value }))
                      }
                      placeholder="0"
                      className="w-24 px-2.5 py-1 rounded-lg border border-border bg-card text-xs font-bold text-right tabular-nums"
                    />
                  )}

                  {checked && splitType === 'percentage' && (
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        value={
                          pctMap[m.id] ??
                          (selectedIds.length > 0 ? (100 / selectedIds.length).toFixed(1) : '0')
                        }
                        onChange={(e) =>
                          setPctMap((prev) => ({ ...prev, [m.id]: e.target.value }))
                        }
                        className="w-16 px-2 py-1 rounded-lg border border-border bg-card text-xs font-bold text-right tabular-nums"
                      />
                      <span className="text-xs text-muted-foreground">%</span>
                    </div>
                  )}

                  {checked && splitType === 'shares' && (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        step="1"
                        min="1"
                        value={weightMap[m.id] ?? '1'}
                        onChange={(e) =>
                          setWeightMap((prev) => ({ ...prev, [m.id]: e.target.value }))
                        }
                        className="w-14 px-2 py-1 rounded-lg border border-border bg-card text-xs font-bold text-right tabular-nums"
                      />
                      <span className="text-[11px] tabular-nums text-muted-foreground">
                        ({formatMoney(previewShare, trip.currency)})
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Ineligible members (Late joiners / Early leavers) */}
          {ineligibleMembers.length > 0 && (
            <div className="pt-1 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Not on trip on this date
              </p>
              {ineligibleMembers.map((m) => {
                const elig = eligibilityMap.get(m.id)!;
                const checked = selectedIds.includes(m.id);
                const previewShare =
                  splitPreview.splits.find((s) => s.memberId === m.id)?.share ?? 0;

                return (
                  <div
                    key={m.id}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border ${
                      checked
                        ? 'border-amber-400 bg-amber-50/70 dark:bg-amber-950/30'
                        : 'border-border bg-muted/60 opacity-75'
                    }`}
                  >
                    <label
                      className={`flex items-center gap-2 flex-1 ${
                        isAdmin ? 'cursor-pointer' : 'cursor-not-allowed'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!isAdmin}
                        onChange={() => toggleMember(m.id, false)}
                        className="w-4 h-4 accent-[var(--accent)]"
                      />
                      <span className="text-sm font-medium">{m.displayName}</span>
                      <span className="px-2 py-0.5 rounded-full bg-card border border-border text-[10px] font-bold text-muted-foreground">
                        {elig.badgeLabel}
                      </span>
                      {checked && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--accent)] text-white text-[10px] font-bold">
                          <ShieldCheck className="w-3 h-3" />
                          Admin included
                        </span>
                      )}
                    </label>
                    {!isAdmin && (
                      <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                        <Lock className="w-3 h-3" />
                        Admin only
                      </span>
                    )}
                    {checked && splitType === 'exact' && (
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={exactMajorMap[m.id] ?? ''}
                        onChange={(e) =>
                          setExactMajorMap((prev) => ({ ...prev, [m.id]: e.target.value }))
                        }
                        className="w-24 px-2 py-1 rounded-lg border border-border bg-card text-xs font-bold text-right tabular-nums"
                      />
                    )}
                    {checked && splitType === 'equal' && totalMinor > 0 && (
                      <span className="text-xs font-bold tabular-nums">
                        {formatMoney(previewShare, trip.currency)}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Live Exact-Split Remaining Indicator */}
          {splitType === 'exact' && totalMinor > 0 && (
            <div
              className={`px-3 py-2 rounded-xl text-xs font-bold tabular-nums ${
                splitPreview.remaining === 0
                  ? 'bg-emerald-50 text-[var(--success)] dark:bg-emerald-950/50'
                  : 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200'
              }`}
            >
              {splitPreview.remaining === 0
                ? 'Exact split matches total (0 left to assign)'
                : splitPreview.remaining > 0
                  ? `${formatMoney(splitPreview.remaining, trip.currency)} left to assign`
                  : `${formatMoney(Math.abs(splitPreview.remaining), trip.currency)} over the total`}
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={saving || !splitPreview.valid}
          className="w-full py-3.5 rounded-2xl bg-[var(--primary)] text-white font-bold hover:opacity-95 min-h-[48px] cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          {editingExpense ? 'Save Changes' : 'Save Expense'}
        </button>
      </form>
    </div>
  );
}
