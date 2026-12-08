'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Loader2, Mail, MapPin, UserCheck } from 'lucide-react';
import { useToast } from '@/components/ui/ToastProvider';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get('next') || '/trips';
  const { toast } = useToast();

  const [mode, setMode] = useState<'guest' | 'magic' | 'google'>('guest');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [upiId, setUpiId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submitAuth = async (provider: 'guest' | 'magic_link' | 'google', nameOverride?: string) => {
    const finalName = (nameOverride ?? displayName).trim();
    if (!finalName) {
      setError('Please enter your display name.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/guest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: finalName,
          email: email.trim(),
          upiId: upiId.trim(),
          provider,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Sign in failed');
      toast(`Welcome, ${data.user.displayName}!`, 'success');
      router.push(nextUrl);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md rounded-3xl bg-card border border-border shadow-xl p-6 sm:p-8 space-y-6">
      <div className="space-y-1.5">
        <div className="flex items-center gap-2 font-extrabold text-xl">
          <span className="w-8 h-8 rounded-xl bg-[var(--primary)] text-white flex items-center justify-center">
            <MapPin className="w-4 h-4 text-[var(--accent)]" />
          </span>
          <span>
            Trip<span className="text-[var(--accent)]">Split</span>
          </span>
        </div>
        <h1 className="text-2xl font-bold pt-2">Join your trip in seconds</h1>
        <p className="text-sm text-muted-foreground">
          Sign in as a guest with just your name, or use email / Google.
        </p>
      </div>

      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-muted">
        {(
          [
            { id: 'guest', label: 'Guest' },
            { id: 'magic', label: 'Magic Link' },
            { id: 'google', label: 'Google' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setMode(tab.id);
              setError('');
            }}
            className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              mode === tab.id
                ? 'bg-card text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs font-medium text-[var(--danger)]">
          {error}
        </div>
      )}

      {mode === 'guest' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitAuth('guest');
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <label htmlFor="guest-name" className="text-sm font-semibold block">
              Display name <span className="text-[var(--danger)]">*</span>
            </label>
            <input
              id="guest-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Riya"
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary)] min-h-[44px]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="guest-upi" className="text-sm font-semibold block">
              UPI ID <span className="text-xs font-normal text-muted-foreground">(optional, for settlement links)</span>
            </label>
            <input
              id="guest-upi"
              type="text"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="e.g. riya@okicici"
              className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary)] min-h-[44px]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-2xl bg-[var(--primary)] text-white font-bold hover:opacity-95 transition-all min-h-[46px] cursor-pointer disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserCheck className="w-4 h-4" />}
            Continue as guest
          </button>
        </form>
      )}

      {mode === 'magic' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const derivedName = displayName.trim() || email.split('@')[0] || 'Traveler';
            submitAuth('magic_link', derivedName);
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <label htmlFor="magic-email" className="text-sm font-semibold block">
              Email address
            </label>
            <input
              id="magic-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary)] min-h-[44px]"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="magic-name" className="text-sm font-semibold block">
              Display name
            </label>
            <input
              id="magic-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Karan"
              className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary)] min-h-[44px]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-2xl bg-[var(--primary)] text-white font-bold hover:opacity-95 min-h-[46px] cursor-pointer disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
            Sign in with Magic Link
          </button>
        </form>
      )}

      {mode === 'google' && (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="google-name" className="text-sm font-semibold block">
              Google account name
            </label>
            <input
              id="google-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Aman Sharma"
              className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary)] min-h-[44px]"
            />
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => submitAuth('google', displayName || 'Traveler')}
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-2xl border border-border bg-background hover:bg-muted font-bold min-h-[46px] cursor-pointer"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            Continue with Google
          </button>
        </div>
      )}

      <div className="pt-2 border-t border-border text-center">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to landing
        </Link>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <Suspense fallback={<div className="text-sm text-muted-foreground">Loading...</div>}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
