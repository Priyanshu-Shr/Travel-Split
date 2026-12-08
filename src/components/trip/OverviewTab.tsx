'use client';

import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  Copy,
  Navigation,
  Plus,
  Share2,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  computeBalances,
  computeBudgetForecast,
  computeTripAnalysis,
  formatMoney,
  toDateInTimezone,
} from '@/lib/finance';
import { CATEGORY_LABELS, MODE_LABELS, ModeIcon } from '@/components/ui/ModeIcon';
import { useToast } from '@/components/ui/ToastProvider';
import type { TripBundle } from './types';

function diffDays(a: string, b: string): number {
  return Math.round(
    (new Date(`${b}T00:00:00Z`).getTime() - new Date(`${a}T00:00:00Z`).getTime()) /
      86_400_000
  );
}

export function OverviewTab({
  bundle,
  onOpenAddExpense,
  onSwitchTab,
}: {
  bundle: TripBundle;
  onOpenAddExpense: () => void;
  onSwitchTab: (tab: 'route' | 'expenses' | 'balances' | 'summary' | 'more') => void;
}) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  const { trip, members, stops, expenses, transfers, currentMember, categoryBudgets, activityLog } =
    bundle;

  const balances = computeBalances(members, expenses, transfers);
  const myBalance = balances.find((b) => b.memberId === currentMember.id)?.net ?? 0;

  const analysis = computeTripAnalysis({
    members,
    expenses,
    transfers,
    stops,
    startDate: trip.startDate,
    endDate: trip.endDate,
  });

  // X20 Live Today View calculations
  const todayStr = toDateInTimezone(new Date().toISOString(), trip.timezone);
  const totalDays = Math.max(diffDays(trip.startDate, trip.endDate) + 1, 1);
  const dayNumber = diffDays(trip.startDate, todayStr) + 1;

  // Determine current stop or next journey
  const nowMs = Date.now();
  let currentStopName = stops[0]?.name ?? trip.origin;
  let nextLeg: { from: string; to: string; mode: NonNullable<(typeof stops)[0]['modeToNext']>; departureAt?: string | null } | null = null;
  let inTransit = false;

  for (let i = 0; i < stops.length; i++) {
    const s = stops[i];
    const arrMs = s.arrivalAt ? Date.parse(s.arrivalAt) : NaN;
    const depMs = s.departureAt ? Date.parse(s.departureAt) : NaN;

    if (!Number.isNaN(arrMs) && !Number.isNaN(depMs) && nowMs >= arrMs && nowMs <= depMs) {
      currentStopName = s.name;
      if (i < stops.length - 1 && s.modeToNext) {
        nextLeg = {
          from: s.name,
          to: stops[i + 1].name,
          mode: s.modeToNext,
          departureAt: s.departureAt,
        };
      }
      break;
    }
    if (!Number.isNaN(depMs) && i < stops.length - 1) {
      const nextArrMs = stops[i + 1].arrivalAt ? Date.parse(stops[i + 1].arrivalAt!) : NaN;
      if (nowMs > depMs && (Number.isNaN(nextArrMs) || nowMs < nextArrMs)) {
        inTransit = true;
        currentStopName = `In transit (${s.name} → ${stops[i + 1].name})`;
        if (s.modeToNext) {
          nextLeg = {
            from: s.name,
            to: stops[i + 1].name,
            mode: s.modeToNext,
            departureAt: s.departureAt,
          };
        }
        break;
      }
    }
  }
  if (!nextLeg && stops.length >= 2 && stops[0].modeToNext) {
    nextLeg = {
      from: stops[0].name,
      to: stops[1].name,
      mode: stops[0].modeToNext,
      departureAt: stops[0].departureAt,
    };
  }

  const todaySpend = expenses
    .filter((e) => !e.deletedAt && e.expenseDate === todayStr)
    .reduce((acc, e) => acc + e.amount, 0);

  // X17 Budget & Forecast
  const forecast = computeBudgetForecast({
    expenses,
    startDate: trip.startDate,
    endDate: trip.endDate,
    todayDate: todayStr > trip.endDate ? trip.endDate : todayStr,
    budget: trip.budget,
    categoryBudgets,
  });

  const joinUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/join/${trip.joinCode}`
      : `/join/${trip.joinCode}`;

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      toast('Invite link copied!', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast(`Join code: ${trip.joinCode}`, 'info');
    }
  };

  const whatsappInviteUrl = `https://wa.me/?text=${encodeURIComponent(
    `Join our "${trip.name}" trip on TripSplit!\nRoute: ${trip.origin} → ${trip.destination}\nJoin link: ${joinUrl}\nCode: ${trip.joinCode}`
  )}`;

  return (
    <div className="space-y-5">
      {/* X20 Live Today Card */}
      <div className="rounded-3xl bg-gradient-to-br from-[#1E1B6B] to-[#312E81] text-white p-5 sm:p-6 shadow-lg space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-xs font-bold">
              <Calendar className="w-3.5 h-3.5 text-[var(--accent)]" />
              {trip.status === 'closed'
                ? 'Trip Completed'
                : dayNumber < 1
                  ? `Starts in ${Math.abs(dayNumber - 1)} day${Math.abs(dayNumber - 1) === 1 ? '' : 's'}`
                  : dayNumber <= totalDays
                    ? `Day ${dayNumber} of ${totalDays}`
                    : `Day ${totalDays} of ${totalDays} (Wrapped)`}
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold flex items-center gap-2 pt-1">
              <Navigation className="w-5 h-5 text-[var(--accent)] shrink-0" />
              {inTransit ? currentStopName : `Current stop: ${currentStopName}`}
            </h2>
          </div>

          {trip.status === 'closed' ? (
            <button
              type="button"
              onClick={() => onSwitchTab('summary')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-[var(--accent)] text-white text-xs font-bold shadow cursor-pointer"
            >
              View Final Summary
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAddExpense}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[var(--accent)] text-white text-xs font-bold shadow hover:brightness-105 min-h-[40px] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Expense
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1">
          <div className="rounded-2xl bg-white/10 p-3">
            <p className="text-[11px] text-indigo-200 font-medium">Next Journey</p>
            {nextLeg ? (
              <p className="text-xs sm:text-sm font-bold flex items-center gap-1.5 mt-1">
                <ModeIcon mode={nextLeg.mode} className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <span className="truncate">
                  {nextLeg.from} → {nextLeg.to}
                </span>
              </p>
            ) : (
              <p className="text-xs font-semibold mt-1 text-indigo-100">Final stop reached</p>
            )}
          </div>

          <div className="rounded-2xl bg-white/10 p-3">
            <p className="text-[11px] text-indigo-200 font-medium">Today&apos;s Spend</p>
            <p className="text-base sm:text-lg font-extrabold tabular-nums mt-0.5">
              {formatMoney(todaySpend, trip.currency)}
            </p>
          </div>

          <div className="rounded-2xl bg-white/10 p-3 col-span-2 sm:col-span-1">
            <p className="text-[11px] text-indigo-200 font-medium">Route Legs</p>
            <button
              type="button"
              onClick={() => onSwitchTab('route')}
              className="text-xs sm:text-sm font-bold text-amber-300 hover:underline mt-1 inline-flex items-center gap-1 cursor-pointer"
            >
              {stops.length} stops · {Math.max(stops.length - 1, 0)} legs
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Quick Stats */}
      <div className="grid sm:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-card border border-border p-5 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-muted-foreground">Total Trip Spend</p>
            <p className="text-2xl font-extrabold tabular-nums mt-1">
              {formatMoney(analysis.totalCost, trip.currency)}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
              Avg {formatMoney(analysis.averagePerDay, trip.currency)} / day · {expenses.length} expenses
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSwitchTab('expenses')}
            className="px-3.5 py-2 rounded-xl bg-muted hover:bg-muted/80 text-xs font-bold cursor-pointer"
          >
            View all
          </button>
        </div>

        <div className="rounded-2xl bg-card border border-border p-5 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-muted-foreground">
              Your Net Balance ({currentMember.displayName})
            </p>
            <p
              className={`text-2xl font-extrabold tabular-nums mt-1 ${
                myBalance > 0
                  ? 'text-[var(--success)]'
                  : myBalance < 0
                    ? 'text-[var(--danger)]'
                    : 'text-foreground'
              }`}
            >
              {formatMoney(myBalance, trip.currency, { showSign: true })}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {myBalance > 0
                ? 'Owed to you'
                : myBalance < 0
                  ? 'You owe the group'
                  : 'All settled up'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSwitchTab('balances')}
            className="px-3.5 py-2 rounded-xl bg-muted hover:bg-muted/80 text-xs font-bold cursor-pointer"
          >
            Explain
          </button>
        </div>
      </div>

      {/* X17 Budget & Forecast */}
      {trip.budget && trip.budget > 0 && (
        <div className="rounded-2xl bg-card border border-border p-5 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[var(--primary)]" />
              <h3 className="text-sm font-bold">Budget &amp; Run-Rate Forecast</h3>
            </div>
            {forecast.alertLevel !== 'none' && (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${
                  forecast.alertLevel === 'red'
                    ? 'bg-red-100 text-[var(--danger)] dark:bg-red-950'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                {forecast.alertLevel === 'red'
                  ? `Over 90% of budget used (${forecast.percentUsed}%)`
                  : `Forecast (${formatMoney(forecast.projectedTotalSpend, trip.currency)}) exceeds budget`}
              </span>
            )}
          </div>

          <div className="w-full h-3 rounded-full bg-muted overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                forecast.alertLevel === 'red'
                  ? 'bg-[var(--danger)]'
                  : forecast.alertLevel === 'amber'
                    ? 'bg-[var(--accent)]'
                    : 'bg-[var(--success)]'
              }`}
              style={{ width: `${Math.min(forecast.percentUsed ?? 0, 100)}%` }}
            />
          </div>

          <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground tabular-nums">
            <span>
              Spent: <strong className="text-foreground">{formatMoney(forecast.totalSpend, trip.currency)}</strong> /{' '}
              {formatMoney(trip.budget, trip.currency)}
            </span>
            <span>
              Projected final:{' '}
              <strong className="text-foreground">
                {formatMoney(forecast.projectedTotalSpend, trip.currency)}
              </strong>{' '}
              (excludes fixed costs from daily run-rate)
            </span>
          </div>

          {forecast.categoryStatus.length > 0 && (
            <div className="grid sm:grid-cols-2 gap-2 pt-1">
              {forecast.categoryStatus.map((cs) => (
                <div
                  key={cs.category}
                  className="flex items-center justify-between text-xs px-3 py-2 rounded-xl bg-muted/60"
                >
                  <span className="font-semibold">{CATEGORY_LABELS[cs.category]}</span>
                  <span className={`tabular-nums font-bold ${cs.overBudget ? 'text-[var(--danger)]' : ''}`}>
                    {formatMoney(cs.spent, trip.currency)} / {formatMoney(cs.budget, trip.currency)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Invite & Members */}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-card border border-border p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Invite Friends</h3>
            <span className="px-2.5 py-1 rounded-lg bg-muted font-mono text-xs font-extrabold tracking-widest">
              {trip.joinCode}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            Anyone joining mid-trip gets their join date recorded automatically and isn&apos;t
            charged for earlier days.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={copyInvite}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-bold min-h-[38px] cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied link' : 'Copy invite link'}
            </button>
            <a
              href={whatsappInviteUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold min-h-[38px]"
            >
              <Share2 className="w-3.5 h-3.5" />
              WhatsApp Invite
            </a>
          </div>
        </div>

        <div className="rounded-2xl bg-card border border-border p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <Users className="w-4 h-4 text-[var(--primary)]" />
              Members ({members.length})
            </h3>
            <button
              type="button"
              onClick={() => onSwitchTab('more')}
              className="text-xs font-bold text-[var(--primary)] hover:underline cursor-pointer"
            >
              Manage
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {members.map((m) => (
              <div
                key={m.id}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold ${
                  m.leftAt
                    ? 'bg-muted/60 border-border text-muted-foreground line-through'
                    : 'bg-background border-border'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-[var(--primary)] text-white text-[10px] flex items-center justify-center font-bold">
                  {m.displayName.charAt(0).toUpperCase()}
                </span>
                <span>{m.displayName}</span>
                {m.role === 'admin' && (
                  <span className="text-[10px] font-bold text-[var(--accent)]">Admin</span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* X7 Recent Activity Feed */}
      <div className="rounded-2xl bg-card border border-border p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold flex items-center gap-1.5">
            <Activity className="w-4 h-4 text-[var(--accent)]" />
            Recent Activity
          </h3>
          <button
            type="button"
            onClick={() => onSwitchTab('more')}
            className="text-xs font-bold text-muted-foreground hover:text-foreground cursor-pointer"
          >
            Full log
          </button>
        </div>
        {activityLog.length === 0 ? (
          <p className="text-xs text-muted-foreground">No activity yet.</p>
        ) : (
          <ul className="space-y-2 text-xs">
            {activityLog.slice(0, 6).map((act) => (
              <li
                key={act.id}
                className="flex items-center justify-between gap-2 py-1.5 border-b border-border/50 last:border-0"
              >
                <span>
                  <strong className="font-semibold">{act.actorName}</strong>{' '}
                  <span className="text-muted-foreground">{formatActivityText(act)}</span>
                </span>
                <span className="text-[11px] text-muted-foreground shrink-0">
                  {new Date(act.createdAt).toLocaleDateString('en-IN', {
                    month: 'short',
                    day: 'numeric',
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function formatActivityText(act: TripBundle['activityLog'][0]): string {
  const p = act.payload;
  switch (act.type) {
    case 'trip_created':
      return `created "${String(p.name ?? 'trip')}"`;
    case 'member_joined':
      return `joined the trip`;
    case 'member_left':
      return `marked ${String(p.memberName ?? 'member')} as left`;
    case 'member_rejoined':
      return `re-added ${String(p.memberName ?? 'member')} (cleared left date)`;
    case 'member_role_changed':
      return `changed ${String(p.memberName ?? 'member')} role to ${String(p.role ?? 'member')}`;
    case 'stop_added':
      return `added stop "${String(p.name ?? '')}"`;
    case 'stop_updated':
      return p.modeToNext
        ? `updated "${String(p.name ?? 'stop')}" (${MODE_LABELS[p.modeToNext as keyof typeof MODE_LABELS] ?? String(p.modeToNext)})`
        : `updated stop "${String(p.name ?? '')}"`;
    case 'stop_deleted':
      return `removed stop "${String(p.name ?? '')}"`;
    case 'stops_reordered':
      return `reordered the route`;
    case 'expense_added':
      return `added "${String(p.title ?? 'expense')}" (${formatMoney(Number(p.amount ?? 0), String(p.currency ?? 'INR'))})`;
    case 'expense_updated':
      return `edited "${String(p.title ?? 'expense')}"`;
    case 'expense_deleted':
      return `deleted "${String(p.title ?? 'expense')}"`;
    case 'transfer_recorded':
      return `recorded payment ${String(p.fromName ?? '')} → ${String(p.toName ?? '')} (${formatMoney(Number(p.amount ?? 0), String(p.currency ?? 'INR'))})`;
    case 'trip_closed':
      return `closed the trip & generated final settlement`;
    case 'trip_reopened':
      return `reopened the trip`;
    default:
      return act.type.replace(/_/g, ' ');
  }
}
