'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  RefreshCw,
  Shield,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  formatMoney,
  parseMajorToMinor,
  SUPPORTED_CURRENCIES,
  toDateInTimezone,
} from '@/lib/finance';
import { useToast } from '@/components/ui/ToastProvider';
import { formatActivityText } from './OverviewTab';
import type { TripBundle } from './types';

export function MoreTab({
  bundle,
  onRefresh,
}: {
  bundle: TripBundle;
  onRefresh: () => Promise<void>;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { trip, members, currentMember, activityLog } = bundle;
  const isAdmin = currentMember.role === 'admin';

  const [markLeftId, setMarkLeftId] = useState<string | null>(null);
  const [leftDate, setLeftDate] = useState(
    toDateInTimezone(new Date().toISOString(), trip.timezone)
  );
  const [confirmDeleteTrip, setConfirmDeleteTrip] = useState(false);

  // Settings form
  const [name, setName] = useState(trip.name);
  const [startDate, setStartDate] = useState(trip.startDate);
  const [endDate, setEndDate] = useState(trip.endDate);
  const [currency, setCurrency] = useState(trip.currency);
  const [budgetMajor, setBudgetMajor] = useState(
    trip.budget ? String(trip.budget / 100) : ''
  );
  const [savingSettings, setSavingSettings] = useState(false);

  // Own UPI ID
  const [myUpi, setMyUpi] = useState(currentMember.upiId ?? '');
  const [savingUpi, setSavingUpi] = useState(false);

  const memberAction = async (
    memberId: string,
    payload: { type: 'set_role' | 'mark_left' | 'rejoin' | 'remove'; role?: 'admin' | 'member'; leftAt?: string }
  ) => {
    try {
      const res = await fetch(`/api/trips/${trip.id}/members/${memberId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Action failed');
      toast('Member updated', 'success');
      setMarkLeftId(null);
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed', 'error');
    }
  };

  const handleRegenCode = async () => {
    try {
      const res = await fetch(`/api/trips/${trip.id}/code`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast(`New invite code: ${data.joinCode}`, 'success');
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed', 'error');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const budget = budgetMajor.trim() ? parseMajorToMinor(budgetMajor) : null;
      const res = await fetch(`/api/trips/${trip.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: trip.version,
          name: name.trim(),
          startDate,
          endDate,
          currency,
          budget: budget && budget > 0 ? budget : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update settings');
      toast('Trip settings saved', 'success');
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleDeleteTrip = async () => {
    try {
      const res = await fetch(`/api/trips/${trip.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Could not delete trip');
      toast('Trip deleted', 'success');
      router.push('/trips');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  const handleSaveUpi = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingUpi(true);
    try {
      const res = await fetch('/api/auth/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: currentMember.displayName,
          upiId: myUpi.trim() || null,
        }),
      });
      if (!res.ok) throw new Error('Failed to save UPI ID');
      toast('UPI ID updated for settlement links!', 'success');
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed', 'error');
    } finally {
      setSavingUpi(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Members List */}
      <div className="rounded-2xl bg-card border border-border p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold flex items-center gap-2">
            <Users className="w-4 h-4 text-[var(--primary)]" />
            Trip Members ({members.length})
          </h2>
          {isAdmin && (
            <button
              type="button"
              onClick={handleRegenCode}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border hover:bg-muted text-xs font-bold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Regenerate Code ({trip.joinCode})
            </button>
          )}
        </div>

        <div className="space-y-2.5">
          {members.map((m) => {
            const joinDateStr = toDateInTimezone(m.joinedAt, trip.timezone);
            const leftDateStr = m.leftAt ? toDateInTimezone(m.leftAt, trip.timezone) : null;

            return (
              <div
                key={m.id}
                className="rounded-2xl border border-border p-3.5 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-full bg-[var(--primary)] text-white text-xs font-bold flex items-center justify-center">
                      {m.displayName.charAt(0).toUpperCase()}
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-sm">{m.displayName}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            m.role === 'admin'
                              ? 'bg-indigo-100 text-[var(--primary)] dark:bg-indigo-950 dark:text-indigo-300'
                              : 'bg-muted text-muted-foreground'
                          }`}
                        >
                          {m.role}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            m.leftAt
                              ? 'bg-red-100 text-[var(--danger)] dark:bg-red-950'
                              : 'bg-emerald-100 text-[var(--success)] dark:bg-emerald-950'
                          }`}
                        >
                          {m.leftAt ? 'Left' : 'Active'}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        Joined {joinDateStr}
                        {leftDateStr ? ` · Left ${leftDateStr}` : ''}
                      </p>
                    </div>
                  </div>

                  {isAdmin && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          memberAction(m.id, {
                            type: 'set_role',
                            role: m.role === 'admin' ? 'member' : 'admin',
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-border hover:bg-muted text-[11px] font-bold cursor-pointer"
                      >
                        <Shield className="w-3 h-3" />
                        {m.role === 'admin' ? 'Demote' : 'Make Admin'}
                      </button>

                      {m.leftAt ? (
                        <button
                          type="button"
                          onClick={() => memberAction(m.id, { type: 'rejoin' })}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                        >
                          <UserPlus className="w-3 h-3" />
                          Rejoin
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setMarkLeftId((cur) => (cur === m.id ? null : m.id))
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-border hover:bg-muted text-[11px] font-bold cursor-pointer"
                        >
                          <UserMinus className="w-3 h-3" />
                          Mark Left
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => memberAction(m.id, { type: 'remove' })}
                        aria-label={`Remove ${m.displayName}`}
                        className="p-1.5 rounded-xl border border-border hover:bg-red-50 text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {markLeftId === m.id && isAdmin && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/60">
                    <label className="text-xs font-semibold">Left date:</label>
                    <input
                      type="date"
                      value={leftDate}
                      onChange={(e) => setLeftDate(e.target.value)}
                      className="px-2.5 py-1 rounded-lg border border-border bg-background text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        memberAction(m.id, {
                          type: 'mark_left',
                          leftAt: `${leftDate}T18:00:00+05:30`,
                        })
                      }
                      className="px-3 py-1 rounded-lg bg-[var(--danger)] text-white text-xs font-bold cursor-pointer"
                    >
                      Confirm Left
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* My UPI ID (X4) */}
      <form
        onSubmit={handleSaveUpi}
        className="rounded-2xl bg-card border border-border p-5 shadow-sm space-y-3"
      >
        <h3 className="text-sm font-extrabold">Your UPI ID (for Settlement QR &amp; Links)</h3>
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={myUpi}
            onChange={(e) => setMyUpi(e.target.value)}
            placeholder="e.g. yourname@okicici"
            className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl border border-border bg-background text-sm min-h-[42px]"
          />
          <button
            type="submit"
            disabled={savingUpi}
            className="px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-bold min-h-[42px] cursor-pointer"
          >
            {savingUpi ? 'Saving...' : 'Save UPI ID'}
          </button>
        </div>
      </form>

      {/* Admin Trip Settings & Budget */}
      {isAdmin && (
        <form
          onSubmit={handleSaveSettings}
          className="rounded-2xl bg-card border border-border p-5 shadow-sm space-y-4"
        >
          <h3 className="text-sm font-extrabold">Trip Settings (Admin)</h3>

          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-muted-foreground">Trip Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm min-h-[40px]"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-muted-foreground">Currency</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm min-h-[40px]"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-muted-foreground">Start Date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm min-h-[40px]"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-muted-foreground">End Date</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm min-h-[40px]"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-muted-foreground">
                Trip Budget ({currency})
              </label>
              <input
                type="number"
                min="0"
                value={budgetMajor}
                onChange={(e) => setBudgetMajor(e.target.value)}
                placeholder="Optional"
                className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm min-h-[40px]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="submit"
              disabled={savingSettings}
              className="px-5 py-2.5 rounded-xl bg-[var(--primary)] text-white text-xs font-bold min-h-[40px] cursor-pointer"
            >
              {savingSettings ? 'Saving...' : 'Save Settings'}
            </button>

            {confirmDeleteTrip ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDeleteTrip}
                  className="px-3.5 py-2 rounded-xl bg-[var(--danger)] text-white text-xs font-bold cursor-pointer"
                >
                  Confirm Delete Trip
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteTrip(false)}
                  className="px-3 py-2 rounded-xl border border-border text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteTrip(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-200 text-[var(--danger)] text-xs font-bold hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Trip
              </button>
            )}
          </div>
        </form>
      )}

      {/* Full Activity Log (X7) */}
      <div className="rounded-2xl bg-card border border-border p-5 shadow-sm space-y-3">
        <h3 className="text-sm font-extrabold flex items-center gap-2">
          <Activity className="w-4 h-4 text-[var(--accent)]" />
          Full Activity Feed ({activityLog.length})
        </h3>
        <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
          {activityLog.map((act) => (
            <div
              key={act.id}
              className="flex items-start justify-between gap-2 text-xs py-2 border-b border-border/50 last:border-0"
            >
              <span>
                <strong>{act.actorName}</strong>{' '}
                <span className="text-muted-foreground">{formatActivityText(act)}</span>
              </span>
              <span className="text-[11px] text-muted-foreground shrink-0">
                {new Date(act.createdAt).toLocaleString('en-IN', {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
