'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { toPng } from 'html-to-image';
import { ArrowLeft, Download, MapPin, Share2, Sparkles } from 'lucide-react';
import { computeSettlement, computeTripAnalysis, formatMoney } from '@/lib/finance';
import { CATEGORY_LABELS } from '@/components/ui/ModeIcon';
import { useToast } from '@/components/ui/ToastProvider';
import type { TripBundle } from '@/components/trip/types';

export default function TripWrappedPage() {
  const params = useParams<{ id: string }>();
  const tripId = params.id;
  const { toast } = useToast();
  const cardRef = useRef<HTMLDivElement>(null);

  const [bundle, setBundle] = useState<TripBundle | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/trips/${tripId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        setBundle(d);
        setLoading(false);
      });
  }, [tripId]);

  const stats = useMemo(() => {
    if (!bundle) return null;
    const analysis = computeTripAnalysis({
      members: bundle.members,
      expenses: bundle.expenses,
      transfers: bundle.transfers,
      stops: bundle.stops,
      startDate: bundle.trip.startDate,
      endDate: bundle.trip.endDate,
    });

    const biggestPayer = [...analysis.paidVsConsumed].sort((a, b) => b.paid - a.paid)[0];
    const topCat = [...analysis.categoryBreakdown].sort((a, b) => b.amount - a.amount)[0];
    const nonZeroDays = analysis.dayWiseTrend.filter((d) => d.amount > 0);
    const priciestDay = [...nonZeroDays].sort((a, b) => b.amount - a.amount)[0];
    const cheapestDay = [...nonZeroDays].sort((a, b) => a.amount - b.amount)[0];
    const settlementCount = computeSettlement(
      analysis.paidVsConsumed.map((m) => ({ memberId: m.memberId, net: m.net }))
    ).length;

    return {
      analysis,
      biggestPayer,
      topCat,
      priciestDay,
      cheapestDay,
      settlementCount,
    };
  }, [bundle]);

  const handleDownloadImage = async () => {
    if (!cardRef.current || !bundle) return;
    try {
      const dataUrl = await toPng(cardRef.current, { pixelRatio: 2 });
      const a = document.createElement('a');
      a.download = `${bundle.trip.name.toLowerCase().replace(/\s+/g, '-')}-wrapped.png`;
      a.href = dataUrl;
      a.click();
      toast('Trip Wrapped image downloaded!', 'success');
    } catch {
      toast('Could not export image in this browser', 'error');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="w-full max-w-md h-96 rounded-3xl bg-card border border-border animate-pulse" />
      </div>
    );
  }

  if (!bundle || !stats) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <Link href="/trips" className="text-sm font-bold underline">
          Back to Trips
        </Link>
      </div>
    );
  }

  const { trip, stops, members } = bundle;
  const whatsappShare = `https://wa.me/?text=${encodeURIComponent(
    `✨ ${trip.name} Wrapped!\nRoute: ${stops.map((s) => s.name).join(' → ')}\nTotal Spend: ${formatMoney(stats.analysis.totalCost, trip.currency)}\nTop Payer: ${stats.biggestPayer?.displayName ?? '-'}\nSettled in just ${stats.settlementCount} payments via TripSplit!`
  )}`;

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 space-y-5">
      <div className="w-full max-w-md flex items-center justify-between">
        <Link
          href={`/trips/${trip.id}`}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Trip
        </Link>
        <span className="text-xs font-bold text-[var(--accent)] inline-flex items-center gap-1">
          <Sparkles className="w-3.5 h-3.5" />
          Trip Wrapped
        </span>
      </div>

      {/* Shareable Recap Card */}
      <div
        ref={cardRef}
        className="w-full max-w-md rounded-3xl bg-gradient-to-br from-[#1E1B6B] via-[#2B268E] to-[#FF8A2B] text-white p-7 shadow-2xl space-y-6"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-amber-200">
            <MapPin className="w-3.5 h-3.5" />
            TripSplit Wrapped
          </div>
          <h1 className="text-3xl font-extrabold">{trip.name}</h1>
          <p className="text-xs text-indigo-100">
            {trip.startDate} – {trip.endDate} · {members.length} Travellers · {stops.length} Stops
          </p>
        </div>

        <div className="rounded-2xl bg-white/12 backdrop-blur p-4">
          <p className="text-xs text-indigo-100">Total Trip Spend</p>
          <p className="text-4xl font-extrabold tabular-nums mt-0.5">
            {formatMoney(stats.analysis.totalCost, trip.currency)}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="rounded-2xl bg-white/12 p-3.5">
            <p className="text-indigo-100">Biggest Payer</p>
            <p className="text-base font-extrabold mt-0.5">
              {stats.biggestPayer?.displayName ?? '—'}
            </p>
            {stats.biggestPayer && (
              <p className="text-[11px] text-amber-200 tabular-nums">
                {formatMoney(stats.biggestPayer.paid, trip.currency)}
              </p>
            )}
          </div>

          <div className="rounded-2xl bg-white/12 p-3.5">
            <p className="text-indigo-100">Top Category</p>
            <p className="text-base font-extrabold mt-0.5">
              {stats.topCat ? CATEGORY_LABELS[stats.topCat.category] : '—'}
            </p>
            {stats.topCat && (
              <p className="text-[11px] text-amber-200 tabular-nums">
                {formatMoney(stats.topCat.amount, trip.currency)}
              </p>
            )}
          </div>

          <div className="rounded-2xl bg-white/12 p-3.5">
            <p className="text-indigo-100">Priciest Day</p>
            <p className="text-sm font-extrabold mt-0.5">{stats.priciestDay?.date ?? '—'}</p>
            {stats.priciestDay && (
              <p className="text-[11px] text-amber-200 tabular-nums">
                {formatMoney(stats.priciestDay.amount, trip.currency)}
              </p>
            )}
          </div>

          <div className="rounded-2xl bg-white/12 p-3.5">
            <p className="text-indigo-100">Cheapest Active Day</p>
            <p className="text-sm font-extrabold mt-0.5">{stats.cheapestDay?.date ?? '—'}</p>
            {stats.cheapestDay && (
              <p className="text-[11px] text-amber-200 tabular-nums">
                {formatMoney(stats.cheapestDay.amount, trip.currency)}
              </p>
            )}
          </div>
        </div>

        <div className="text-center text-xs font-bold text-amber-100 pt-1">
          {stops.map((s) => s.name).join(' → ')} · Settled in {stats.settlementCount} payments
        </div>
      </div>

      <div className="w-full max-w-md flex gap-3">
        <button
          type="button"
          onClick={handleDownloadImage}
          className="flex-1 inline-flex items-center justify-center gap-2 py-3 rounded-2xl bg-[var(--primary)] text-white text-xs font-bold cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Download PNG
        </button>
        <a
          href={whatsappShare}
          target="_blank"
          rel="noreferrer"
          className="flex-1 inline-flex items-center justify-center gap-2 py-3 rounded-2xl bg-emerald-600 text-white text-xs font-bold"
        >
          <Share2 className="w-4 h-4" />
          Share on WhatsApp
        </a>
      </div>
    </div>
  );
}
