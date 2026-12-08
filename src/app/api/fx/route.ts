import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  const from = (req.nextUrl.searchParams.get('from') ?? 'USD').toUpperCase();
  const to = (req.nextUrl.searchParams.get('to') ?? 'INR').toUpperCase();

  if (from === to) {
    return NextResponse.json({ rate: 1, fallback: false });
  }

  try {
    const res = await fetch(
      `https://api.frankfurter.app/latest?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      { signal: AbortSignal.timeout(3500) }
    );
    if (!res.ok) {
      throw new Error(`Frankfurter HTTP ${res.status}`);
    }
    const data = (await res.json()) as { rates?: Record<string, number> };
    const rate = data.rates?.[to];
    if (typeof rate === 'number' && rate > 0) {
      return NextResponse.json({ rate, fallback: false });
    }
    throw new Error('Rate missing');
  } catch {
    return NextResponse.json({
      rate: null,
      fallback: true,
      message: 'Live FX rate unavailable — enter exchange rate manually.',
    });
  }
}
