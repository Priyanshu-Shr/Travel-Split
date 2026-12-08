'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Check, Loader2, Plus, Trash2 } from 'lucide-react';
import {
  SUPPORTED_CURRENCIES,
  TRAVEL_MODES,
  parseMajorToMinor,
  type TravelMode,
} from '@/lib/finance';
import { MODE_LABELS } from '@/components/ui/ModeIcon';
import { useToast } from '@/components/ui/ToastProvider';

export default function NewTripPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState('');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [startDate, setStartDate] = useState('2026-12-08');
  const [endDate, setEndDate] = useState('2026-12-13');
  const [currency, setCurrency] = useState('INR');
  const [status, setStatus] = useState<'planning' | 'ongoing'>('ongoing');
  const [budgetMajor, setBudgetMajor] = useState('');
  const [originMode, setOriginMode] = useState<TravelMode>('train');
  const [intermediateStops, setIntermediateStops] = useState<
    { name: string; modeToNext: TravelMode }[]
  >([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => r.json())
      .then((d) => {
        if (!d.user) router.replace('/login?next=/trips/new');
      });
  }, [router]);

  const handleNext1 = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !origin.trim() || !destination.trim()) {
      setError('Please fill in trip name, origin, and destination.');
      return;
    }
    setError('');
    setStep(2);
  };

  const handleNext2 = (e: React.FormEvent) => {
    e.preventDefault();
    if (!startDate || !endDate || endDate < startDate) {
      setError('End date must be on or after start date.');
      return;
    }
    setError('');
    setStep(3);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const budget = budgetMajor.trim() ? parseMajorToMinor(budgetMajor) : null;
      const res = await fetch('/api/trips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          origin: origin.trim(),
          destination: destination.trim(),
          startDate,
          endDate,
          currency,
          status,
          budget: budget && budget > 0 ? budget : null,
          originMode,
          intermediateStops: intermediateStops.filter((s) => s.name.trim().length > 0),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create trip');
      toast('Trip created! Share the join code with your group.', 'success');
      router.push(`/trips/${data.trip.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create trip');
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-3xl bg-card border border-border shadow-xl p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/trips"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="w-4 h-4" />
            Dashboard
          </Link>
          <span className="text-xs font-bold text-muted-foreground">Step {step} of 3</span>
        </div>

        {/* Progress Bar */}
        <div className="grid grid-cols-3 gap-2">
          {[1, 2, 3].map((s) => (
            <div
              key={s}
              className={`h-1.5 rounded-full transition-colors ${
                s <= step ? 'bg-[var(--primary)]' : 'bg-muted'
              }`}
            />
          ))}
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs font-medium text-[var(--danger)]">
            {error}
          </div>
        )}

        {step === 1 && (
          <form onSubmit={handleNext1} className="space-y-4">
            <div>
              <h1 className="text-2xl font-extrabold">Trip Basics</h1>
              <p className="text-sm text-muted-foreground">Where are you heading?</p>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="trip-name" className="text-sm font-semibold block">
                Trip Name
              </label>
              <input
                id="trip-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Ladakh Road Trip"
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm min-h-[44px]"
              />
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="trip-origin" className="text-sm font-semibold block">
                  Origin
                </label>
                <input
                  id="trip-origin"
                  type="text"
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  placeholder="e.g. Delhi"
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm min-h-[44px]"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="trip-dest" className="text-sm font-semibold block">
                  Destination
                </label>
                <input
                  id="trip-dest"
                  type="text"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="e.g. Leh"
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm min-h-[44px]"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-2xl bg-[var(--primary)] text-white font-bold min-h-[46px] cursor-pointer"
            >
              Next: Dates &amp; Currency
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={handleNext2} className="space-y-4">
            <div>
              <h1 className="text-2xl font-extrabold">Dates &amp; Currency</h1>
              <p className="text-sm text-muted-foreground">Set your trip window and base currency.</p>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="start-date" className="text-sm font-semibold block">
                  Start Date
                </label>
                <input
                  id="start-date"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm min-h-[44px]"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="end-date" className="text-sm font-semibold block">
                  End Date
                </label>
                <input
                  id="end-date"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm min-h-[44px]"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="currency" className="text-sm font-semibold block">
                  Base Currency
                </label>
                <select
                  id="currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm min-h-[44px]"
                >
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.symbol} {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="trip-status" className="text-sm font-semibold block">
                  Status
                </label>
                <select
                  id="trip-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'planning' | 'ongoing')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm min-h-[44px]"
                >
                  <option value="ongoing">Ongoing</option>
                  <option value="planning">Planning</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="trip-budget" className="text-sm font-semibold block">
                Total Trip Budget <span className="text-xs font-normal text-muted-foreground">(optional)</span>
              </label>
              <input
                id="trip-budget"
                type="number"
                min="0"
                step="1"
                value={budgetMajor}
                onChange={(e) => setBudgetMajor(e.target.value)}
                placeholder="e.g. 25000"
                className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm min-h-[44px]"
              />
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-4 py-3 rounded-2xl border border-border font-semibold text-sm cursor-pointer"
              >
                Back
              </button>
              <button
                type="submit"
                className="flex-1 inline-flex items-center justify-center gap-2 py-3 rounded-2xl bg-[var(--primary)] text-white font-bold min-h-[46px] cursor-pointer"
              >
                Next: First Stops
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        {step === 3 && (
          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <h1 className="text-2xl font-extrabold">Initial Route Stops</h1>
              <p className="text-sm text-muted-foreground">
                Origin ({origin}) and Destination ({destination}) are created automatically. Add
                any intermediate stops now or later!
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Travel mode leaving {origin}
              </label>
              <select
                value={originMode}
                onChange={(e) => setOriginMode(e.target.value as TravelMode)}
                className="w-full px-3 py-2.5 rounded-xl border border-border bg-background text-sm min-h-[44px]"
              >
                {TRAVEL_MODES.map((m) => (
                  <option key={m} value={m}>
                    {MODE_LABELS[m]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              {intermediateStops.map((s, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={s.name}
                    onChange={(e) => {
                      const next = [...intermediateStops];
                      next[idx].name = e.target.value;
                      setIntermediateStops(next);
                    }}
                    placeholder={`Stop #${idx + 1} (e.g. Manali)`}
                    className="flex-1 px-3 py-2 rounded-xl border border-border bg-background text-sm min-h-[42px]"
                  />
                  <select
                    value={s.modeToNext}
                    onChange={(e) => {
                      const next = [...intermediateStops];
                      next[idx].modeToNext = e.target.value as TravelMode;
                      setIntermediateStops(next);
                    }}
                    className="px-2.5 py-2 rounded-xl border border-border bg-background text-xs min-h-[42px]"
                  >
                    {TRAVEL_MODES.map((m) => (
                      <option key={m} value={m}>
                        {MODE_LABELS[m]}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      setIntermediateStops((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="p-2 rounded-xl border border-border hover:bg-red-50 text-[var(--danger)] cursor-pointer"
                    aria-label="Remove stop"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}

              <button
                type="button"
                onClick={() =>
                  setIntermediateStops((prev) => [...prev, { name: '', modeToNext: 'car' }])
                }
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--primary)] hover:underline cursor-pointer py-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add intermediate stop
              </button>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-4 py-3 rounded-2xl border border-border font-semibold text-sm cursor-pointer"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 inline-flex items-center justify-center gap-2 py-3 rounded-2xl bg-[var(--accent)] text-white font-bold min-h-[46px] cursor-pointer disabled:opacity-60"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                Create Trip
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
