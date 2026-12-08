'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, Compass, KeyRound, Loader2, Sparkles } from 'lucide-react';
import { useToast } from '@/components/ui/ToastProvider';

export function LandingActions({ isSignedIn }: { isSignedIn: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [showJoinInput, setShowJoinInput] = useState(false);
  const [joinCode, setJoinCode] = useState('');

  const handleTryDemo = async () => {
    setLoadingDemo(true);
    try {
      const res = await fetch('/api/demo', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to launch demo');
      toast('Loaded Rajasthan Trip demo sandbox!', 'success');
      router.push(`/trips/${data.tripId}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not start demo', 'error');
      setLoadingDemo(false);
    }
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = joinCode.trim().toUpperCase();
    if (!code) return;
    router.push(`/join/${encodeURIComponent(code)}`);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleTryDemo}
          disabled={loadingDemo}
          className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-[var(--accent)] text-white font-bold shadow-lg shadow-orange-500/25 hover:brightness-105 active:scale-[0.99] transition-all min-h-[48px] cursor-pointer disabled:opacity-60"
        >
          {loadingDemo ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <Sparkles className="w-5 h-5" />
          )}
          Try the demo trip
        </button>

        <Link
          href={isSignedIn ? '/trips/new' : '/login?next=/trips/new'}
          className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-[var(--primary)] text-white font-semibold shadow-md hover:opacity-95 transition-all min-h-[48px]"
        >
          <Compass className="w-5 h-5" />
          Start a trip
          <ArrowRight className="w-4 h-4" />
        </Link>

        <button
          type="button"
          onClick={() => setShowJoinInput((v) => !v)}
          className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl border border-border bg-card text-foreground font-semibold hover:bg-muted transition-all min-h-[48px] cursor-pointer"
        >
          <KeyRound className="w-4 h-4 text-[var(--accent)]" />
          Join with code
        </button>
      </div>

      {showJoinInput && (
        <form
          onSubmit={handleJoinSubmit}
          className="flex flex-wrap items-center gap-2 p-3 rounded-2xl bg-card border border-border shadow-sm max-w-md"
        >
          <input
            type="text"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            placeholder="Enter 6-char code (e.g. RAJ482)"
            maxLength={10}
            aria-label="Trip join code"
            className="flex-1 min-w-[160px] px-3 py-2 rounded-xl border border-border bg-background text-sm font-mono uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-sm font-semibold hover:opacity-95 min-h-[40px] cursor-pointer"
          >
            Join
          </button>
        </form>
      )}
    </div>
  );
}
