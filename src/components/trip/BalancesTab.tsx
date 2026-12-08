'use client';

import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Handshake,
  Loader2,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  computeBalances,
  computeMemberLedger,
  computeSettlement,
  formatMoney,
  parseMajorToMinor,
  toDateInTimezone,
} from '@/lib/finance';
import { useToast } from '@/components/ui/ToastProvider';
import type { TripBundle } from './types';

export function BalancesTab({
  bundle,
  onRefresh,
}: {
  bundle: TripBundle;
  onRefresh: () => Promise<void>;
}) {
  const { toast } = useToast();
  const { trip, members, expenses, transfers, currentMember } = bundle;
  const isClosed = trip.status === 'closed';

  const [expandedMemberId, setExpandedMemberId] = useState<string | null>(null);
  const [ledgerMemberId, setLedgerMemberId] = useState<string | null>(null);
  const [showExcluded, setShowExcluded] = useState(false);

  // X15 Record Payment modal
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [fromMem, setFromMem] = useState(currentMember.id);
  const [toMem, setToMem] = useState(
    members.find((m) => m.id !== currentMember.id)?.id ?? currentMember.id
  );
  const [trAmount, setTrAmount] = useState('');
  const [trDate, setTrDate] = useState(
    toDateInTimezone(new Date().toISOString(), trip.timezone)
  );
  const [trNote, setTrNote] = useState('');
  const [savingTr, setSavingTr] = useState(false);

  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );

  const balances = useMemo(
    () => computeBalances(members, expenses, transfers),
    [members, expenses, transfers]
  );
  const suggestedSettlement = useMemo(
    () => computeSettlement(balances),
    [balances]
  );

  const maxAbs = Math.max(...balances.map((b) => Math.abs(b.net)), 1);

  const activeLedger = useMemo(() => {
    if (!ledgerMemberId) return null;
    return computeMemberLedger({
      memberId: ledgerMemberId,
      members,
      expenses,
      transfers,
      timezone: trip.timezone,
    });
  }, [ledgerMemberId, members, expenses, transfers, trip.timezone]);

  const handleRecordTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    let amountMinor = 0;
    try {
      amountMinor = parseMajorToMinor(trAmount);
    } catch {
      toast('Enter a valid amount', 'error');
      return;
    }
    if (amountMinor <= 0) {
      toast('Amount must be greater than 0', 'error');
      return;
    }
    setSavingTr(true);
    try {
      const res = await fetch(`/api/trips/${trip.id}/transfers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fromMember: fromMem,
          toMember: toMem,
          amount: amountMinor,
          transferDate: trDate,
          note: trNote.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not record payment');
      toast('Mid-trip payment recorded! Balances updated.', 'success');
      setShowTransferModal(false);
      setTrAmount('');
      setTrNote('');
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed', 'error');
    } finally {
      setSavingTr(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold">Live Balances</h2>
          <p className="text-xs text-muted-foreground">
            Tap any person to inspect their full ledger &amp; see why expenses were or weren&apos;t charged.
          </p>
        </div>

        {!isClosed && members.length >= 2 && (
          <button
            type="button"
            onClick={() => setShowTransferModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-bold min-h-[38px] cursor-pointer shadow-xs"
          >
            <Handshake className="w-4 h-4" />
            Record Payment
          </button>
        )}
      </div>

      {/* Member Balance Cards */}
      <div className="space-y-2.5">
        {balances.map((b) => {
          const m = memberMap.get(b.memberId)!;
          const isExpanded = expandedMemberId === b.memberId;
          const pct = Math.round((Math.abs(b.net) / maxAbs) * 100);

          return (
            <div
              key={b.memberId}
              className="rounded-2xl bg-card border border-border p-4 shadow-2xs space-y-3"
            >
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setExpandedMemberId((cur) => (cur === b.memberId ? null : b.memberId))
                  }
                  className="flex items-center gap-2.5 text-left flex-1 cursor-pointer"
                >
                  <span className="w-9 h-9 rounded-full bg-[var(--primary)] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                    {m.displayName.charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-sm">{m.displayName}</span>
                      {m.leftAt && (
                        <span className="px-1.5 py-0.5 rounded-full bg-muted text-[10px] font-bold text-muted-foreground">
                          Left
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {b.net > 0 ? 'Is owed' : b.net < 0 ? 'Owes' : 'Settled'}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-3">
                  <span
                    className={`font-extrabold text-base tabular-nums ${
                      b.net > 0
                        ? 'text-[var(--success)]'
                        : b.net < 0
                          ? 'text-[var(--danger)]'
                          : 'text-muted-foreground'
                    }`}
                  >
                    {formatMoney(b.net, trip.currency, { showSign: true })}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setLedgerMemberId(b.memberId);
                      setShowExcluded(false);
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-muted hover:bg-muted/80 text-xs font-bold cursor-pointer"
                  >
                    Explain
                  </button>
                </div>
              </div>

              {/* Balance Bar */}
              <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    b.net > 0
                      ? 'bg-[var(--success)]'
                      : b.net < 0
                        ? 'bg-[var(--danger)]'
                        : 'bg-slate-400'
                  }`}
                  style={{ width: `${b.net === 0 ? 0 : Math.max(pct, 6)}%` }}
                />
              </div>

              {isExpanded && (
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border/60 text-xs">
                  <div>
                    <span className="text-muted-foreground block">Total Paid</span>
                    <strong className="tabular-nums">{formatMoney(b.paid, trip.currency)}</strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Consumed</span>
                    <strong className="tabular-nums">{formatMoney(b.consumed, trip.currency)}</strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Transfers Net</span>
                    <strong className="tabular-nums">
                      {formatMoney(b.transfersOut - b.transfersIn, trip.currency, {
                        showSign: true,
                      })}
                    </strong>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Suggested Settlement Preview (FR-4.4) */}
      <div className="rounded-2xl bg-card border border-border p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold">Suggested Settlement Right Now</h3>
          <span className="text-xs font-semibold text-muted-foreground">
            {suggestedSettlement.length} payment{suggestedSettlement.length === 1 ? '' : 's'}
          </span>
        </div>

        {suggestedSettlement.length === 0 ? (
          <p className="text-xs text-muted-foreground">Everyone is all settled up right now!</p>
        ) : (
          <ul className="space-y-2">
            {suggestedSettlement.map((p, idx) => (
              <li
                key={idx}
                className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-muted/60 text-sm"
              >
                <span className="flex items-center gap-2 font-semibold">
                  <span>{memberMap.get(p.from)?.displayName}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>{memberMap.get(p.to)?.displayName}</span>
                </span>
                <span className="font-extrabold tabular-nums">
                  {formatMoney(p.amount, trip.currency)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Mid-trip Transfers List */}
      {transfers.length > 0 && (
        <div className="rounded-2xl bg-card border border-border p-5 shadow-sm space-y-2.5">
          <h3 className="text-sm font-bold">Recorded Mid-Trip Payments</h3>
          <ul className="space-y-2 text-xs">
            {transfers.map((tr) => (
              <li
                key={tr.id}
                className="flex items-center justify-between py-1.5 border-b border-border/50 last:border-0"
              >
                <span>
                  <strong>{memberMap.get(tr.fromMember)?.displayName}</strong> paid{' '}
                  <strong>{memberMap.get(tr.toMember)?.displayName}</strong>
                  {tr.note ? ` · ${tr.note}` : ''}
                </span>
                <span className="font-bold tabular-nums">
                  {formatMoney(tr.amount, trip.currency)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* X14 Explain My Balance Ledger Drawer */}
      {activeLedger && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-card border border-border p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between sticky top-0 bg-card pb-2 border-b border-border/60">
              <div>
                <h3 className="text-lg font-extrabold">
                  {memberMap.get(activeLedger.memberId)?.displayName}&apos;s Balance Ledger
                </h3>
                <p className="text-xs text-muted-foreground">
                  Final balance:{' '}
                  <strong className="tabular-nums text-foreground">
                    {formatMoney(activeLedger.finalRunningBalance, trip.currency, {
                      showSign: true,
                    })}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLedgerMemberId(null)}
                className="p-2 rounded-xl hover:bg-muted cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeLedger.entries.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4">
                No expenses or transfers affect this member yet.
              </p>
            ) : (
              <div className="space-y-2">
                {activeLedger.entries.map((row) => (
                  <div
                    key={`${row.kind}-${row.id}`}
                    className="rounded-xl border border-border p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold flex items-center gap-1.5">
                        {row.title}
                        {row.forceIncluded && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-orange-50 text-[var(--accent)] text-[10px]">
                            <ShieldCheck className="w-3 h-3" />
                            Admin included
                          </span>
                        )}
                      </span>
                      <span
                        className={`font-extrabold tabular-nums ${
                          row.delta >= 0 ? 'text-[var(--success)]' : 'text-[var(--danger)]'
                        }`}
                      >
                        {formatMoney(row.delta, trip.currency, { showSign: true })}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>
                        {row.date}
                        {row.kind === 'expense'
                          ? ` · Total ${formatMoney(row.totalAmount, trip.currency)} paid by ${row.paidByName} · Share ${formatMoney(row.memberShare, trip.currency)}`
                          : row.note
                            ? ` · ${row.note}`
                            : ''}
                      </span>
                      <span className="tabular-nums font-semibold">
                        Bal: {formatMoney(row.runningBalance, trip.currency, { showSign: true })}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Collapsed Not Charged Group */}
            {activeLedger.excludedExpenses.length > 0 && (
              <div className="pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowExcluded((v) => !v)}
                  className="flex items-center justify-between w-full py-2 text-xs font-bold text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <span>
                    Not charged ({activeLedger.excludedExpenses.length} expense
                    {activeLedger.excludedExpenses.length === 1 ? '' : 's'})
                  </span>
                  {showExcluded ? (
                    <ChevronDown className="w-4 h-4" />
                  ) : (
                    <ChevronRight className="w-4 h-4" />
                  )}
                </button>
                {showExcluded && (
                  <div className="space-y-1.5 pt-1">
                    {activeLedger.excludedExpenses.map((ex) => (
                      <div
                        key={ex.expenseId}
                        className="flex items-center justify-between px-3 py-2 rounded-xl bg-muted/60 text-xs"
                      >
                        <div>
                          <p className="font-semibold">{ex.title}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {ex.date} · {formatMoney(ex.totalAmount, trip.currency)}
                          </p>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-card border border-border text-[10px] font-bold text-muted-foreground">
                          {ex.reason}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* X15 Mid-trip Settle-up Modal */}
      {showTransferModal && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleRecordTransfer}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-card border border-border p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">Record Mid-Trip Payment</h3>
              <button
                type="button"
                onClick={() => setShowTransferModal(false)}
                className="p-2 rounded-xl hover:bg-muted cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-muted-foreground">
              Transfers adjust net balances immediately without changing total trip spend or
              category charts.
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold uppercase text-muted-foreground">From</label>
                <select
                  value={fromMem}
                  onChange={(e) => setFromMem(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm min-h-[42px]"
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.displayName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold uppercase text-muted-foreground">To</label>
                <select
                  value={toMem}
                  onChange={(e) => setToMem(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm min-h-[42px]"
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.displayName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold uppercase text-muted-foreground">
                  Amount ({trip.currency})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={trAmount}
                  onChange={(e) => setTrAmount(e.target.value)}
                  placeholder="1000"
                  required
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm font-bold tabular-nums min-h-[42px]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold uppercase text-muted-foreground">Date</label>
                <input
                  type="date"
                  value={trDate}
                  onChange={(e) => setTrDate(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm min-h-[42px]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold uppercase text-muted-foreground">Note</label>
              <input
                type="text"
                value={trNote}
                onChange={(e) => setTrNote(e.target.value)}
                placeholder="e.g. GPay mid-trip settle"
                className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm min-h-[42px]"
              />
            </div>

            <button
              type="submit"
              disabled={savingTr}
              className="w-full py-3 rounded-2xl bg-[var(--primary)] text-white font-bold min-h-[46px] cursor-pointer inline-flex items-center justify-center gap-2"
            >
              {savingTr && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Payment
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
