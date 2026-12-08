'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Calendar,
  KeyRound,
  LogOut,
  MapPin,
  Plus,
  Sparkles,
  Users,
} from 'lucide-react';
import { formatMoney } from '@/lib/finance';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { useToast } from '@/components/ui/ToastProvider';

interface TripSummary {
  id: string;
  name: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  currency: string;
  joinCode: string;
  status: 'planning' | 'ongoing' | 'closed';
  memberCount: number;
  totalSpent: number;
  myRole: 'admin' | 'member';
  isDemo: boolean;
}

export default function TripsDashboardPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [user, setUser] = useState<{ id: string; displayName: string } | null>(null);
  const [trips, setTrips] = useState<TripSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [joinCode, setJoinCode] = useState('');
  const [launchingDemo, setLaunchingDemo] = useState(false);

  useEffect(() => {
    async function load() {
      const meRes = await fetch('/api/auth/me');
      const meData = await meRes.json();
      if (!meData.user) {
        router.replace('/login?next=/trips');
        return;
      }
      setUser(meData.user);
      const tRes = await fetch('/api/trips');
      const tData = await tRes.json();
      setTrips(tData.trips ?? []);
      setLoading(false);
    }
    load();
  }, [router]);

  const handleLaunchDemo = async () => {
    setLaunchingDemo(true);
    try {
      const res = await fetch('/api/demo', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast('Rajasthan Trip demo ready!', 'success');
      router.push(`/trips/${data.tripId}`);
    } catch {
      toast('Could not start demo trip', 'error');
      setLaunchingDemo(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/');
  };

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-border bg-card sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 font-extrabold text-lg">
            <span className="w-8 h-8 rounded-xl bg-[var(--primary)] text-white flex items-center justify-center">
              <MapPin className="w-4 h-4 text-[var(--accent)]" />
            </span>
            Trip<span className="text-[var(--accent)]">Split</span>
          </Link>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            {user && (
              <span className="hidden sm:inline text-sm font-semibold text-muted-foreground px-2">
                {user.displayName}
              </span>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border text-xs font-semibold hover:bg-muted cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold">Your Trips</h1>
            <p className="text-sm text-muted-foreground">
              Collaborate on routes, split expenses, and settle fairly.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleLaunchDemo}
              disabled={launchingDemo}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl border border-[var(--accent)]/40 bg-orange-50/70 dark:bg-orange-950/30 text-[var(--accent)] text-sm font-bold hover:bg-orange-100/80 min-h-[44px] cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              Try Demo Trip
            </button>
            <Link
              href="/trips/new"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[var(--primary)] text-white text-sm font-bold hover:opacity-95 min-h-[44px]"
            >
              <Plus className="w-4 h-4" />
              New Trip
            </Link>
          </div>
        </div>

        {/* Join with code bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (joinCode.trim()) {
              router.push(`/join/${encodeURIComponent(joinCode.trim().toUpperCase())}`);
            }
          }}
          className="flex flex-wrap items-center gap-2 p-3 rounded-2xl bg-card border border-border shadow-sm"
        >
          <KeyRound className="w-4 h-4 text-[var(--accent)] ml-1" />
          <input
            type="text"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            placeholder="Have an invite code? Enter 6-character code to join..."
            maxLength={10}
            className="flex-1 min-w-[200px] px-2 py-1.5 bg-transparent text-sm font-mono uppercase focus:outline-none"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-bold min-h-[38px] cursor-pointer"
          >
            Join Trip
          </button>
        </form>

        {loading ? (
          <div className="grid sm:grid-cols-2 gap-4">
            {[1, 2].map((i) => (
              <div key={i} className="h-44 rounded-2xl bg-card border border-border animate-pulse" />
            ))}
          </div>
        ) : trips.length === 0 ? (
          <div className="rounded-3xl bg-card border border-dashed border-border p-10 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-muted flex items-center justify-center mx-auto">
              <MapPin className="w-6 h-6 text-[var(--accent)]" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-bold">No trips yet</h2>
              <p className="text-sm text-muted-foreground max-w-md mx-auto">
                Start a brand-new group trip, join a friend&apos;s trip with a code, or load the
                Rajasthan Trip demo to explore everything in one click.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                href="/trips/new"
                className="px-5 py-2.5 rounded-2xl bg-[var(--primary)] text-white text-sm font-bold"
              >
                Create first trip
              </Link>
              <button
                type="button"
                onClick={handleLaunchDemo}
                className="px-5 py-2.5 rounded-2xl bg-[var(--accent)] text-white text-sm font-bold cursor-pointer"
              >
                Try Rajasthan Demo
              </button>
            </div>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-4">
            {trips.map((trip) => (
              <Link
                key={trip.id}
                href={`/trips/${trip.id}`}
                className="group rounded-2xl bg-card border border-border p-5 shadow-sm hover:shadow-md hover:border-[var(--primary)]/40 transition-all flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-lg font-bold group-hover:text-[var(--primary)] transition-colors">
                          {trip.name}
                        </h2>
                        {trip.isDemo && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300">
                            DEMO
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {trip.origin} → {trip.destination}
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-bold capitalize ${
                        trip.status === 'closed'
                          ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          : trip.status === 'planning'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                      }`}
                    >
                      {trip.status}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border/60 text-xs">
                  <div className="flex items-center gap-3 text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      {trip.startDate} – {trip.endDate}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" />
                      {trip.memberCount}
                    </span>
                  </div>
                  <span className="font-bold text-sm tabular-nums">
                    {formatMoney(trip.totalSpent, trip.currency)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
