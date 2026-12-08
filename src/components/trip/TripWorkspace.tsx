'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  BarChart3,
  LayoutDashboard,
  MapPin,
  MoreHorizontal,
  Plus,
  Receipt,
  Scale,
  Users,
  Wifi,
} from 'lucide-react';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { BalancesTab } from './BalancesTab';
import { ExpenseSheet } from './ExpenseSheet';
import { ExpensesTab } from './ExpensesTab';
import { MoreTab } from './MoreTab';
import { OverviewTab } from './OverviewTab';
import { RouteTab } from './RouteTab';
import { SummaryTab } from './SummaryTab';
import type { ExpenseWithMeta, TripBundle } from './types';

type TabId = 'overview' | 'route' | 'expenses' | 'balances' | 'summary' | 'more';

export function TripWorkspace({ tripId }: { tripId: string }) {
  const router = useRouter();
  const { toast } = useToast();

  const [bundle, setBundle] = useState<TripBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<TabId>('overview');
  const [liveConnected, setLiveConnected] = useState(false);

  const [expenseSheetOpen, setExpenseSheetOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseWithMeta | null>(null);

  const fetchBundle = useCallback(async () => {
    try {
      const res = await fetch(`/api/trips/${tripId}`, { cache: 'no-store' });
      if (res.status === 401) {
        router.replace(`/login?next=/trips/${tripId}`);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not load trip');
        setLoading(false);
        return;
      }
      setBundle(data);
      setError('');
      setLoading(false);
    } catch {
      setError('Failed to load trip data');
      setLoading(false);
    }
  }, [tripId, router]);

  useEffect(() => {
    fetchBundle();
  }, [fetchBundle]);

  // X2 Realtime sync via Server-Sent Events
  useEffect(() => {
    const es = new EventSource(`/api/trips/${tripId}/events`);
    es.onopen = () => setLiveConnected(true);
    es.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === 'connected') {
          setLiveConnected(true);
        } else if (msg.type === 'trip_update') {
          fetchBundle();
        }
      } catch {
        // ignore keepalives
      }
    };
    es.onerror = () => {
      setLiveConnected(false);
    };
    return () => {
      es.close();
      setLiveConnected(false);
    };
  }, [tripId, fetchBundle]);

  const switchDemoPersona = async (userId: string, name: string) => {
    try {
      const res = await fetch('/api/auth/guest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: name,
          provider: 'switch',
          switchUserId: userId,
        }),
      });
      if (!res.ok) throw new Error('Could not switch persona');
      toast(`Switched active user to ${name}`, 'info');
      await fetchBundle();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Switch failed', 'error');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen p-4 sm:p-8 max-w-5xl mx-auto space-y-4">
        <div className="h-14 rounded-2xl bg-card border border-border animate-pulse" />
        <div className="h-44 rounded-3xl bg-card border border-border animate-pulse" />
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="h-28 rounded-2xl bg-card border border-border animate-pulse" />
          <div className="h-28 rounded-2xl bg-card border border-border animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !bundle) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-card border border-border p-8 text-center space-y-4">
          <h1 className="text-xl font-bold">Unable to open trip</h1>
          <p className="text-sm text-muted-foreground">{error || 'Trip not found'}</p>
          <Link
            href="/trips"
            className="inline-block px-5 py-2.5 rounded-2xl bg-[var(--primary)] text-white text-sm font-bold"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const navItems: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'route', label: 'Route', icon: MapPin },
    { id: 'expenses', label: 'Expenses', icon: Receipt },
    { id: 'balances', label: 'Balances', icon: Scale },
    { id: 'summary', label: 'Summary', icon: BarChart3 },
    { id: 'more', label: 'More', icon: MoreHorizontal },
  ];

  const { trip, members, currentMember } = bundle;
  const isClosed = trip.status === 'closed';

  return (
    <div className="min-h-screen flex flex-col pb-24 md:pb-8">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-border bg-card/90 backdrop-blur no-print">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/trips"
              className="p-2 rounded-xl border border-border hover:bg-muted shrink-0"
              aria-label="Back to trips"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-extrabold text-base sm:text-lg truncate">{trip.name}</h1>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${
                    isClosed
                      ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                  }`}
                >
                  {trip.status}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground truncate">
                {trip.origin} → {trip.destination} · {trip.startDate} to {trip.endDate}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              title={liveConnected ? 'Realtime sync connected' : 'Sync reconnecting'}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                liveConnected
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'border-border bg-muted text-muted-foreground'
              }`}
            >
              <Wifi className="w-3 h-3" />
              <span className="hidden sm:inline">{liveConnected ? 'Live' : 'Sync'}</span>
            </span>
            <ThemeToggle />
          </div>
        </div>

        {/* Demo Persona Switcher for Evaluators */}
        {trip.isDemo && (
          <div className="border-t border-border bg-indigo-50/70 dark:bg-indigo-950/30 px-4 py-2">
            <div className="max-w-6xl mx-auto flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold text-[var(--primary)] dark:text-indigo-300 inline-flex items-center gap-1">
                <Users className="w-3.5 h-3.5" />
                Demo Persona:
              </span>
              {members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => m.userId && switchDemoPersona(m.userId, m.displayName)}
                  className={`px-2.5 py-1 rounded-full font-bold transition-all cursor-pointer ${
                    m.id === currentMember.id
                      ? 'bg-[var(--primary)] text-white shadow-2xs'
                      : 'bg-card border border-border hover:bg-muted'
                  }`}
                >
                  {m.displayName} {m.role === 'admin' ? '(Admin)' : ''}
                </button>
              ))}
            </div>
          </div>
        )}
      </header>

      {/* Main Content + Desktop Sidebar */}
      <div className="max-w-6xl w-full mx-auto px-4 pt-6 flex gap-6 flex-1">
        {/* Desktop Sidebar */}
        <aside className="hidden md:flex flex-col w-56 shrink-0 gap-1.5 no-print">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold transition-all cursor-pointer ${
                  active
                    ? 'bg-[var(--primary)] text-white shadow-sm'
                    : 'text-muted-foreground hover:bg-card hover:text-foreground'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}

          {!isClosed && (
            <button
              type="button"
              onClick={() => {
                setEditingExpense(null);
                setExpenseSheetOpen(true);
              }}
              className="mt-4 flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-[var(--accent)] text-white text-sm font-extrabold shadow-md hover:brightness-105 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Expense
            </button>
          )}
        </aside>

        {/* Active Tab View */}
        <main className="flex-1 min-w-0">
          {tab === 'overview' && (
            <OverviewTab
              bundle={bundle}
              onOpenAddExpense={() => {
                setEditingExpense(null);
                setExpenseSheetOpen(true);
              }}
              onSwitchTab={(t) => setTab(t)}
            />
          )}
          {tab === 'route' && <RouteTab bundle={bundle} onRefresh={fetchBundle} />}
          {tab === 'expenses' && (
            <ExpensesTab
              bundle={bundle}
              onAddExpense={() => {
                setEditingExpense(null);
                setExpenseSheetOpen(true);
              }}
              onEditExpense={(exp) => {
                setEditingExpense(exp);
                setExpenseSheetOpen(true);
              }}
              onRefresh={fetchBundle}
            />
          )}
          {tab === 'balances' && <BalancesTab bundle={bundle} onRefresh={fetchBundle} />}
          {tab === 'summary' && <SummaryTab bundle={bundle} onRefresh={fetchBundle} />}
          {tab === 'more' && <MoreTab bundle={bundle} onRefresh={fetchBundle} />}
        </main>
      </div>

      {/* Mobile Floating + Button */}
      {!isClosed && (
        <button
          type="button"
          onClick={() => {
            setEditingExpense(null);
            setExpenseSheetOpen(true);
          }}
          aria-label="Quick add expense"
          className="md:hidden fixed right-4 bottom-20 z-30 w-14 h-14 rounded-full bg-[var(--accent)] text-white shadow-xl flex items-center justify-center hover:brightness-105 active:scale-95 transition-transform no-print cursor-pointer"
        >
          <Plus className="w-7 h-7" />
        </button>
      )}

      {/* Mobile Bottom Tab Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-border bg-card/95 backdrop-blur grid grid-cols-6 no-print">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center justify-center py-2.5 gap-0.5 text-[10px] font-bold min-h-[56px] cursor-pointer ${
                active ? 'text-[var(--primary)] dark:text-indigo-300' : 'text-muted-foreground'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-[var(--accent)]' : ''}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Quick Entry / Edit Expense Sheet */}
      {expenseSheetOpen && (
        <ExpenseSheet
          bundle={bundle}
          editingExpense={editingExpense}
          onClose={() => {
            setExpenseSheetOpen(false);
            setEditingExpense(null);
          }}
          onSaved={fetchBundle}
        />
      )}
    </div>
  );
}
