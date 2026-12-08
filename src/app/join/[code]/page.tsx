'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Loader2,
  MapPin,
  Users,
} from 'lucide-react';
import { useToast } from '@/components/ui/ToastProvider';

interface JoinPreview {
  trip: {
    id: string;
    name: string;
    origin: string;
    destination: string;
    startDate: string;
    endDate: string;
    status: 'planning' | 'ongoing' | 'closed';
    currency: string;
  };
  members: { displayName: string; role: 'admin' | 'member' }[];
}

export default function JoinTripPage() {
  const params = useParams<{ code: string }>();
  const code = decodeURIComponent(params.code || '').toUpperCase();
  const router = useRouter();
  const { toast } = useToast();

  const [preview, setPreview] = useState<JoinPreview | null>(null);
  const [user, setUser] = useState<{ id: string; displayName: string } | null>(null);
  const [guestName, setGuestName] = useState('');
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [pRes, uRes] = await Promise.all([
          fetch(`/api/trips/join?code=${encodeURIComponent(code)}`),
          fetch('/api/auth/me'),
        ]);
        const pData = await pRes.json();
        const uData = await uRes.json();
        if (!active) return;

        if (!pRes.ok) {
          setError(pData.error || 'Invalid or expired join code.');
        } else {
          setPreview(pData);
        }
        setUser(uData.user ?? null);
      } catch {
        if (active) setError('Could not verify join code.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [code]);

  const handleConfirmJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user && !guestName.trim()) {
      setError('Please enter your display name to join.');
      return;
    }
    setJoining(true);
    setError('');
    try {
      const res = await fetch('/api/trips/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          guestName: user ? undefined : guestName.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to join trip');
      toast(
        data.alreadyMember ? 'Welcome back to the trip!' : 'Joined trip! Your join date has been recorded.',
        'success'
      );
      router.push(`/trips/${data.tripId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to join');
      setJoining(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl bg-card border border-border p-8 space-y-4 animate-pulse">
          <div className="h-6 bg-muted rounded-lg w-2/3" />
          <div className="h-4 bg-muted rounded-lg w-1/2" />
          <div className="h-24 bg-muted rounded-2xl" />
          <div className="h-11 bg-muted rounded-2xl" />
        </div>
      </div>
    );
  }

  if (error && !preview) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl bg-card border border-border shadow-xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/60 text-[var(--danger)] flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold">Join link not valid</h1>
          <p className="text-sm text-muted-foreground">{error}</p>
          <div className="flex justify-center gap-3 pt-2">
            <Link
              href="/"
              className="px-5 py-2.5 rounded-xl bg-[var(--primary)] text-white text-sm font-semibold"
            >
              Go Home
            </Link>
            <Link
              href="/trips"
              className="px-5 py-2.5 rounded-xl border border-border text-sm font-semibold"
            >
              My Trips
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!preview) return null;

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <form
        onSubmit={handleConfirmJoin}
        className="w-full max-w-md rounded-3xl bg-card border border-border shadow-xl p-6 sm:p-8 space-y-6"
      >
        <div className="space-y-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-50 dark:bg-orange-950 text-[var(--accent)] text-xs font-bold font-mono">
            Code: {code}
          </span>
          <h1 className="text-2xl font-extrabold">{preview.trip.name}</h1>
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5" />
              {preview.trip.origin} → {preview.trip.destination}
            </span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              {preview.trip.startDate} to {preview.trip.endDate}
            </span>
          </div>
        </div>

        <div className="rounded-2xl bg-muted/60 p-4 space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" />
            Travellers ({preview.members.length})
          </p>
          <div className="flex flex-wrap gap-1.5">
            {preview.members.map((m, idx) => (
              <span
                key={idx}
                className="px-2.5 py-1 rounded-full bg-card border border-border text-xs font-semibold"
              >
                {m.displayName} {m.role === 'admin' ? '· Admin' : ''}
              </span>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/70 dark:border-indigo-800/50 p-3.5 text-xs text-muted-foreground">
          Joining now records your <strong className="text-foreground">join date</strong>. You won&apos;t
          be charged for earlier expenses unless an Admin explicitly includes you.
        </div>

        {error && (
          <p className="text-xs font-semibold text-[var(--danger)]">{error}</p>
        )}

        {user ? (
          <div className="text-sm font-medium">
            Joining as <span className="font-bold">{user.displayName}</span>
          </div>
        ) : (
          <div className="space-y-1.5">
            <label htmlFor="join-guest-name" className="text-sm font-semibold block">
              Your display name <span className="text-[var(--danger)]">*</span>
            </label>
            <input
              id="join-guest-name"
              type="text"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="e.g. Neha"
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm min-h-[44px]"
            />
          </div>
        )}

        <button
          type="submit"
          disabled={joining || preview.trip.status === 'closed'}
          className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-2xl bg-[var(--primary)] text-white font-bold hover:opacity-95 min-h-[48px] cursor-pointer disabled:opacity-50"
        >
          {joining ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
          {preview.trip.status === 'closed' ? 'Trip is Closed' : 'Confirm & Join Trip'}
        </button>
      </form>
    </div>
  );
}
