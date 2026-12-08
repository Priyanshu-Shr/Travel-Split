import Link from 'next/link';
import {
  MapPin,
  Scale,
  Users,
  CheckCircle2,
  ArrowRight,
  Train,
  Car,
  Bus,
} from 'lucide-react';
import { getCurrentUser } from '@/lib/auth/session';
import { LandingActions } from '@/components/LandingActions';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

export default async function HomePage() {
  const user = await getCurrentUser();

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-border bg-card/80 backdrop-blur sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 font-extrabold text-xl tracking-tight">
            <span className="w-9 h-9 rounded-xl bg-[var(--primary)] text-white flex items-center justify-center shadow-sm">
              <MapPin className="w-5 h-5 text-[var(--accent)]" />
            </span>
            <span>
              Trip<span className="text-[var(--accent)]">Split</span>
            </span>
          </Link>

          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            {user ? (
              <Link
                href="/trips"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-sm font-semibold hover:opacity-95 min-h-[40px]"
              >
                My Trips ({user.displayName})
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-border bg-card hover:bg-muted text-sm font-semibold min-h-[40px]"
              >
                Sign in
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-12 md:py-20 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-xs font-bold text-[var(--primary)] dark:text-indigo-300">
              <span>GDG IIT Patna × Hack2Skill</span>
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
              <span>Real-time Group Trip Planner</span>
            </div>

            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.1]">
              Plan the route together, split every rupee fairly,{' '}
              <span className="text-[var(--accent)]">settle in the fewest payments.</span>
            </h1>

            <p className="text-base sm:text-lg text-muted-foreground max-w-xl leading-relaxed">
              Multi-stop journeys with mixed travel modes, late joiners &amp; early leavers
              handled automatically, exact paise rounding, and one-tap minimised settlement.
            </p>

            <LandingActions isSignedIn={Boolean(user)} />

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs font-medium text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[var(--success)]" />
                Deterministic integer-paise math
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[var(--success)]" />
                Late-joiner eligibility built in
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[var(--success)]" />
                Live multi-user sync
              </span>
            </div>
          </div>

          {/* Visual Preview Card */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl bg-card border border-border shadow-xl p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
                    Pre-filled Demo Fixture
                  </span>
                  <h2 className="text-xl font-bold mt-0.5">Rajasthan Trip</h2>
                  <p className="text-xs text-muted-foreground">Dec 1 – Dec 6 · 4 Friends · INR</p>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  Ongoing
                </span>
              </div>

              <div className="flex items-center justify-between gap-1 text-xs font-semibold bg-muted/70 rounded-2xl p-3 overflow-x-auto">
                <span className="px-2 py-1 rounded-lg bg-card shadow-xs">Delhi</span>
                <Train className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
                <span className="px-2 py-1 rounded-lg bg-card shadow-xs">Jaipur</span>
                <Car className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                <span className="px-2 py-1 rounded-lg bg-card shadow-xs border border-[var(--accent)]/40">
                  Ajmer
                </span>
                <Car className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                <span className="px-2 py-1 rounded-lg bg-card shadow-xs">Pushkar</span>
                <Bus className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
                <span className="px-2 py-1 rounded-lg bg-card shadow-xs">Udaipur</span>
              </div>

              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between py-1.5 border-b border-border/60">
                  <span className="text-muted-foreground">Total Trip Spend</span>
                  <span className="font-bold tabular-nums">₹14,600</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-border/60">
                  <span className="text-muted-foreground">
                    Neha <span className="text-xs text-[var(--accent)]">(Joined Day 4)</span>
                  </span>
                  <span className="font-bold tabular-nums text-[var(--success)]">+₹1,200</span>
                </div>
                <div className="flex items-center justify-between py-1.5">
                  <span className="text-muted-foreground">Karan</span>
                  <span className="font-bold tabular-nums text-[var(--danger)]">−₹3,400</span>
                </div>
              </div>

              <div className="rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/70 dark:border-indigo-800/50 p-3.5 space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wide text-[var(--primary)] dark:text-indigo-300">
                  Minimised Settlement (3 payments)
                </p>
                <p className="text-xs font-medium flex justify-between">
                  <span>Karan → Aman</span>
                  <span className="font-bold tabular-nums">₹3,400</span>
                </p>
                <p className="text-xs font-medium flex justify-between">
                  <span>Riya → Neha</span>
                  <span className="font-bold tabular-nums">₹1,200</span>
                </p>
                <p className="text-xs font-medium flex justify-between">
                  <span>Riya → Aman</span>
                  <span className="font-bold tabular-nums">₹1,000</span>
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 3 Feature Highlights */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-16 grid md:grid-cols-3 gap-6">
          <div className="rounded-2xl bg-card border border-border p-6 shadow-sm space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-indigo-50 dark:bg-indigo-950 flex items-center justify-center text-[var(--primary)] dark:text-indigo-300">
              <MapPin className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-bold">Multi-Stop Collaborative Route</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Insert intermediate stops anytime, reorder stops transactionally, pick travel modes
              per leg (train, cab, bus, flight, bike, walk), and view an interactive route map.
            </p>
          </div>

          <div className="rounded-2xl bg-card border border-border p-6 shadow-sm space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-orange-50 dark:bg-orange-950 flex items-center justify-center text-[var(--accent)]">
              <Users className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-bold">Late Joiners &amp; Early Leavers</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Members joining on Day 4 aren&apos;t charged for Day 1–3 expenses unless an Admin
              force-includes them. Fixed pre-booked costs stay cleanly separated.
            </p>
          </div>

          <div className="rounded-2xl bg-card border border-border p-6 shadow-sm space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950 flex items-center justify-center text-[var(--success)]">
              <Scale className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-bold">Exact Rounding &amp; Settlement</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Integer-paise arithmetic with largest-remainder rounding guarantees splits always
              sum to the exact total. Optimal debt simplification minimises final transfers.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
