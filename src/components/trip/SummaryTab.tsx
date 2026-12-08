'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowRight,
  CheckCircle2,
  Lock,
  Printer,
  QrCode,
  Share2,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import {
  buildUpiDeepLink,
  computeBalances,
  computeSettlement,
  computeTripAnalysis,
  formatMoney,
} from '@/lib/finance';
import { CATEGORY_COLORS, CATEGORY_LABELS, MODE_LABELS } from '@/components/ui/ModeIcon';
import { useToast } from '@/components/ui/ToastProvider';
import type { SettlementPaymentRow, TripBundle } from './types';

export function SummaryTab({
  bundle,
  onRefresh,
}: {
  bundle: TripBundle;
  onRefresh: () => Promise<void>;
}) {
  const { toast } = useToast();
  const { trip, members, stops, expenses, transfers, currentMember, settlementPayments } =
    bundle;
  const isAdmin = currentMember.role === 'admin';
  const isClosed = trip.status === 'closed';

  const [confirmClose, setConfirmClose] = useState(false);
  const [closing, setClosing] = useState(false);
  const [qrPayment, setQrPayment] = useState<{
    fromName: string;
    toName: string;
    upiId: string;
    amount: number;
    upiUrl: string;
  } | null>(null);

  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );

  const analysis = useMemo(
    () =>
      computeTripAnalysis({
        members,
        expenses,
        transfers,
        stops,
        startDate: trip.startDate,
        endDate: trip.endDate,
      }),
    [members, expenses, transfers, stops, trip.startDate, trip.endDate]
  );

  const liveBalances = useMemo(
    () => computeBalances(members, expenses, transfers),
    [members, expenses, transfers]
  );

  const liveSettlement = useMemo(
    () => computeSettlement(liveBalances),
    [liveBalances]
  );

  const displayedPayments: (SettlementPaymentRow | { id?: string; fromMember: string; toMember: string; amount: number; status?: 'pending' | 'paid' })[] =
    isClosed && settlementPayments.length > 0
      ? settlementPayments
      : liveSettlement.map((p) => ({
          fromMember: p.from,
          toMember: p.to,
          amount: p.amount,
        }));

  const handleCloseOrReopen = async (action: 'close' | 'reopen') => {
    setClosing(true);
    try {
      const res = await fetch(`/api/trips/${trip.id}/close`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Action failed');
      toast(
        action === 'close'
          ? 'Trip closed! Final settlement generated.'
          : 'Trip reopened for editing.',
        'success'
      );
      setConfirmClose(false);
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed', 'error');
    } finally {
      setClosing(false);
    }
  };

  const togglePaid = async (p: SettlementPaymentRow) => {
    const nextStatus = p.status === 'paid' ? 'pending' : 'paid';
    try {
      const res = await fetch(`/api/trips/${trip.id}/settlement/${p.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) throw new Error('Failed to update status');
      toast(nextStatus === 'paid' ? 'Marked as paid!' : 'Marked as pending', 'success');
      await onRefresh();
    } catch {
      toast('Could not update payment status', 'error');
    }
  };

  // X5 WhatsApp Settlement Summary
  const whatsappText = useMemo(() => {
    const lines = [
      `*${trip.name} — Final Settlement*`,
      `Total Trip Cost: ${formatMoney(analysis.totalCost, trip.currency)}`,
      '',
      displayedPayments.length === 0
        ? 'Everyone is settled up!'
        : '*Who pays whom:*',
      ...displayedPayments.map(
        (p) =>
          `• ${memberMap.get(p.fromMember)?.displayName ?? 'Member'} → ${
            memberMap.get(p.toMember)?.displayName ?? 'Member'
          }: ${formatMoney(p.amount, trip.currency)}`
      ),
    ];
    return `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`;
  }, [trip.name, trip.currency, analysis.totalCost, displayedPayments, memberMap]);

  const nonZeroCategories = analysis.categoryBreakdown.filter((c) => c.amount > 0);

  return (
    <div className="space-y-6">
      {/* Header & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold">
            {isClosed ? 'End-of-Trip Summary & Settlement' : 'Summary Preview'}
          </h2>
          <p className="text-xs text-muted-foreground">
            {isClosed
              ? 'Trip is closed and expenses are locked.'
              : 'Live preview — close the trip when finished to lock expenses and snapshot the final settlement.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-card hover:bg-muted text-xs font-bold min-h-[38px] cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / PDF
          </button>

          <Link
            href={`/trips/${trip.id}/wrapped`}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-[#1E1B6B] to-[#FF8A2B] text-white text-xs font-bold min-h-[38px]"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Trip Wrapped
          </Link>

          {isAdmin &&
            (isClosed ? (
              <button
                type="button"
                disabled={closing}
                onClick={() => handleCloseOrReopen('reopen')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-card hover:bg-muted text-xs font-bold min-h-[38px] cursor-pointer"
              >
                <Unlock className="w-3.5 h-3.5" />
                Reopen Trip
              </button>
            ) : confirmClose ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={closing}
                  onClick={() => handleCloseOrReopen('close')}
                  className="px-3.5 py-2 rounded-xl bg-[var(--danger)] text-white text-xs font-bold min-h-[38px] cursor-pointer"
                >
                  {closing ? 'Closing...' : 'Confirm Close'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClose(false)}
                  className="px-2.5 py-2 rounded-xl border border-border text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClose(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-bold min-h-[38px] cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                Close Trip
              </button>
            ))}
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl bg-card border border-border p-4 shadow-2xs">
          <p className="text-xs text-muted-foreground font-semibold">Total Trip Cost</p>
          <p className="text-xl sm:text-2xl font-extrabold tabular-nums mt-1">
            {formatMoney(analysis.totalCost, trip.currency)}
          </p>
        </div>
        <div className="rounded-2xl bg-card border border-border p-4 shadow-2xs">
          <p className="text-xs text-muted-foreground font-semibold">Average / Day</p>
          <p className="text-xl sm:text-2xl font-extrabold tabular-nums mt-1">
            {formatMoney(analysis.averagePerDay, trip.currency)}
          </p>
        </div>
        <div className="rounded-2xl bg-card border border-border p-4 shadow-2xs col-span-2 sm:col-span-1">
          <p className="text-xs text-muted-foreground font-semibold">Settlement Payments</p>
          <p className="text-xl sm:text-2xl font-extrabold tabular-nums mt-1">
            {displayedPayments.length}
          </p>
        </div>
      </div>

      {/* Minimised Settlement Plan */}
      <div className="rounded-2xl bg-card border-2 border-[var(--primary)]/20 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold">Minimised Settlement Plan</h3>
            <p className="text-xs text-muted-foreground">
              Fewest possible transfers using exact-match + optimal debt simplification.
            </p>
          </div>
          <a
            href={whatsappText}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold no-print"
          >
            <Share2 className="w-3.5 h-3.5" />
            Share to WhatsApp
          </a>
        </div>

        {displayedPayments.length === 0 ? (
          <p className="text-sm font-medium text-muted-foreground">
            All balances are zero — no settlement payments needed!
          </p>
        ) : (
          <div className="space-y-2.5">
            {displayedPayments.map((p, idx) => {
              const fromName = memberMap.get(p.fromMember)?.displayName ?? 'Member';
              const toMember = memberMap.get(p.toMember);
              const toName = toMember?.displayName ?? 'Member';
              const upiId = toMember?.upiId;
              const upiUrl = upiId
                ? buildUpiDeepLink({
                    upiId,
                    payeeName: toName,
                    amountMinor: p.amount,
                    note: `${trip.name} settlement`,
                  })
                : null;
              const isPaid = 'status' in p && p.status === 'paid';

              return (
                <div
                  key={'id' in p && p.id ? p.id : idx}
                  className={`flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl border ${
                    isPaid
                      ? 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
                      : 'bg-muted/50 border-border'
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-bold">
                    <span>{fromName}</span>
                    <ArrowRight className="w-4 h-4 text-[var(--accent)]" />
                    <span>{toName}</span>
                    <span className="ml-2 text-base font-extrabold tabular-nums">
                      {formatMoney(p.amount, trip.currency)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 no-print">
                    {trip.currency === 'INR' && upiUrl && upiId && (
                      <>
                        <a
                          href={upiUrl}
                          className="px-3 py-1.5 rounded-xl bg-[var(--primary)] text-white text-xs font-bold"
                        >
                          Pay via UPI
                        </a>
                        <button
                          type="button"
                          onClick={() =>
                            setQrPayment({
                              fromName,
                              toName,
                              upiId,
                              amount: p.amount,
                              upiUrl,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-border bg-card text-xs font-bold cursor-pointer"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          QR
                        </button>
                      </>
                    )}

                    {'id' in p && p.id && (
                      <button
                        type="button"
                        onClick={() => togglePaid(p as SettlementPaymentRow)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                          isPaid
                            ? 'bg-[var(--success)] text-white'
                            : 'border border-border bg-card hover:bg-muted'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {isPaid ? 'Paid' : 'Mark as paid'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Charts Grid */}
      <div className="grid lg:grid-cols-2 gap-5">
        {/* Category Breakdown Donut + Table */}
        <div className="rounded-2xl bg-card border border-border p-5 shadow-sm space-y-4">
          <h3 className="text-sm font-extrabold">Category-wise Breakdown</h3>
          {nonZeroCategories.length === 0 ? (
            <p className="text-xs text-muted-foreground">No expenses yet.</p>
          ) : (
            <>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={nonZeroCategories.map((c) => ({
                        name: CATEGORY_LABELS[c.category],
                        value: c.amount / 100,
                        color: CATEGORY_COLORS[c.category],
                      }))}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={52}
                      outerRadius={84}
                      paddingAngle={2}
                    >
                      {nonZeroCategories.map((c) => (
                        <Cell key={c.category} fill={CATEGORY_COLORS[c.category]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: unknown) =>
                        formatMoney(Math.round(Number(val) * 100), trip.currency)
                      }
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5 text-xs">
                {nonZeroCategories.map((c) => (
                  <div key={c.category} className="flex items-center justify-between py-1 border-b border-border/50 last:border-0">
                    <span className="flex items-center gap-2 font-semibold">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: CATEGORY_COLORS[c.category] }}
                      />
                      {CATEGORY_LABELS[c.category]}
                    </span>
                    <span className="tabular-nums font-bold">
                      {formatMoney(c.amount, trip.currency)} ({c.percentage}%)
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Day-wise Spending Trend */}
        <div className="rounded-2xl bg-card border border-border p-5 shadow-sm space-y-4">
          <h3 className="text-sm font-extrabold">Day-wise Spending Trend</h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={analysis.dayWiseTrend.map((d) => ({
                  date: d.date.slice(5),
                  amount: d.amount / 100,
                }))}
              >
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip
                  formatter={(val: unknown) =>
                    formatMoney(Math.round(Number(val) * 100), trip.currency)
                  }
                />
                <Bar dataKey="amount" name="Spend" fill="#FF8A2B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Paid vs Consumed per person */}
      <div className="rounded-2xl bg-card border border-border p-5 shadow-sm space-y-4">
        <h3 className="text-sm font-extrabold">Paid vs. Consumed per Person</h3>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={analysis.paidVsConsumed.map((m) => ({
                name: m.displayName,
                Paid: m.paid / 100,
                Consumed: m.consumed / 100,
              }))}
            >
              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
              <XAxis dataKey="name" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip
                formatter={(val: unknown) =>
                  formatMoney(Math.round(Number(val) * 100), trip.currency)
                }
              />
              <Legend />
              <Bar dataKey="Paid" fill="#1E1B6B" radius={[6, 6, 0, 0]} />
              <Bar dataKey="Consumed" fill="#16A34A" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border text-muted-foreground text-left">
                <th className="py-2 pr-3">Member</th>
                <th className="py-2 px-3 text-right">Paid</th>
                <th className="py-2 px-3 text-right">Consumed (Share)</th>
                <th className="py-2 pl-3 text-right">Net Balance</th>
              </tr>
            </thead>
            <tbody>
              {analysis.paidVsConsumed.map((row) => (
                <tr key={row.memberId} className="border-b border-border/50 last:border-0">
                  <td className="py-2.5 pr-3 font-bold">{row.displayName}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">
                    {formatMoney(row.paid, trip.currency)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums">
                    {formatMoney(row.consumed, trip.currency)}
                  </td>
                  <td
                    className={`py-2.5 pl-3 text-right tabular-nums font-extrabold ${
                      row.net > 0
                        ? 'text-[var(--success)]'
                        : row.net < 0
                          ? 'text-[var(--danger)]'
                          : ''
                    }`}
                  >
                    {formatMoney(row.net, trip.currency, { showSign: true })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* X16 Spend by Stop & Cost by Travel Mode */}
      {(analysis.spendByStop.some((s) => s.amount > 0) ||
        analysis.costByTravelMode.length > 0) && (
        <div className="grid lg:grid-cols-2 gap-5">
          <div className="rounded-2xl bg-card border border-border p-5 shadow-sm space-y-3">
            <h3 className="text-sm font-extrabold">Spend by Stop</h3>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analysis.spendByStop.map((s) => ({
                    name: s.stopName,
                    amount: s.amount / 100,
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(val: unknown) =>
                      formatMoney(Math.round(Number(val) * 100), trip.currency)
                    }
                  />
                  <Bar dataKey="amount" name="Spend" fill="#1E1B6B" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-2xl bg-card border border-border p-5 shadow-sm space-y-3">
            <h3 className="text-sm font-extrabold">Transport Cost by Travel Mode</h3>
            {analysis.costByTravelMode.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Link transport expenses to a stop to see cost per travel mode.
              </p>
            ) : (
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground text-left">
                    <th className="py-2">Travel Mode</th>
                    <th className="py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {analysis.costByTravelMode.map((item) => (
                    <tr key={item.mode} className="border-b border-border/50 last:border-0">
                      <td className="py-2.5 font-semibold">{MODE_LABELS[item.mode]}</td>
                      <td className="py-2.5 text-right font-bold tabular-nums">
                        {formatMoney(item.amount, trip.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* X4 UPI QR Modal */}
      {qrPayment && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-card border border-border p-6 text-center space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base">Scan to Pay via UPI</h3>
              <button
                type="button"
                onClick={() => setQrPayment(null)}
                className="p-1.5 rounded-xl hover:bg-muted cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-white p-4 rounded-2xl inline-block mx-auto">
              <QRCodeSVG value={qrPayment.upiUrl} size={190} />
            </div>
            <div className="space-y-1 text-sm">
              <p className="font-bold">
                {qrPayment.fromName} → {qrPayment.toName}
              </p>
              <p className="text-2xl font-extrabold tabular-nums text-[var(--primary)]">
                {formatMoney(qrPayment.amount, 'INR')}
              </p>
              <p className="text-xs text-muted-foreground font-mono">{qrPayment.upiId}</p>
            </div>
            <a
              href={qrPayment.upiUrl}
              className="block w-full py-2.5 rounded-2xl bg-[var(--primary)] text-white text-xs font-bold"
            >
              Open UPI App
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
