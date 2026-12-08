import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/lib/db/sqlite';

const SuggestionReqSchema = z.object({
  stopName: z.string().trim().min(1).max(100),
  previousStop: z.string().trim().max(100).optional(),
  travelMode: z.string().trim().max(30).optional(),
});

interface StopSuggestion {
  bestTimeToVisit: string;
  mustSeePlaces: string[];
  localFood: string[];
  approxTravelTime: string;
  source: 'gemini' | 'cache' | 'fallback';
  notice?: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = SuggestionReqSchema.parse(await req.json());
    const cacheKey = `${body.stopName.toLowerCase()}::${(body.previousStop ?? '').toLowerCase()}::${body.travelMode ?? ''}`;
    const db = getDb();

    const cached = db
      .prepare('SELECT payload FROM ai_stop_cache WHERE stop_name = ?')
      .get(cacheKey) as { payload: string } | undefined;

    if (cached) {
      const parsed = JSON.parse(cached.payload) as StopSuggestion;
      return NextResponse.json({ ...parsed, source: 'cache' });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
      try {
        const prompt = `Provide concise travel suggestions for "${body.stopName}"${
          body.previousStop ? ` (travelling from ${body.previousStop} by ${body.travelMode || 'road/rail'})` : ''
        }. Return strict JSON with keys: bestTimeToVisit (string), mustSeePlaces (array of 3 short strings), localFood (array of 3 short strings), approxTravelTime (string). Do NOT include prices or money estimates.`;

        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
            apiKey
          )}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(6000),
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { responseMimeType: 'application/json' },
            }),
          }
        );

        if (res.ok) {
          const json = (await res.json()) as {
            candidates?: { content?: { parts?: { text?: string }[] } }[];
          };
          const raw = json.candidates?.[0]?.content?.parts?.[0]?.text;
          if (raw) {
            const parsed = JSON.parse(raw) as Omit<StopSuggestion, 'source'>;
            const result: StopSuggestion = {
              bestTimeToVisit: parsed.bestTimeToVisit || 'Morning or late afternoon',
              mustSeePlaces: Array.isArray(parsed.mustSeePlaces) ? parsed.mustSeePlaces.slice(0, 4) : [],
              localFood: Array.isArray(parsed.localFood) ? parsed.localFood.slice(0, 4) : [],
              approxTravelTime: parsed.approxTravelTime || 'Depends on traffic/schedule',
              source: 'gemini',
            };
            db.prepare(
              'INSERT OR REPLACE INTO ai_stop_cache (stop_name, payload, updated_at) VALUES (?, ?, ?)'
            ).run(cacheKey, JSON.stringify(result), new Date().toISOString());

            return NextResponse.json(result);
          }
        }
      } catch {
        // Fall through gracefully
      }
    }

    // Graceful fallback when GEMINI_API_KEY is unset or rate-limited
    const fallback: StopSuggestion = {
      bestTimeToVisit: 'Early morning (7–10 AM) or golden hour before sunset',
      mustSeePlaces: [
        `${body.stopName} Old Town / Heritage Quarter`,
        `${body.stopName} Main Viewpoint or Waterfront`,
        `Local Craft & Night Market in ${body.stopName}`,
      ],
      localFood: [
        `Regional thali / street specialties in ${body.stopName}`,
        'Freshly brewed chai & local bakery snacks',
        'Popular rooftop cafe near city center',
      ],
      approxTravelTime: body.previousStop
        ? `Check live ${body.travelMode || 'route'} transit from ${body.previousStop}`
        : 'Starting point',
      source: 'fallback',
      notice:
        'Showing offline travel tips (set GEMINI_API_KEY for live Gemini AI suggestions).',
    };

    return NextResponse.json(fallback);
  } catch {
    return NextResponse.json(
      {
        bestTimeToVisit: 'Daytime hours',
        mustSeePlaces: ['City center'],
        localFood: ['Local specialties'],
        approxTravelTime: 'Varies',
        source: 'fallback',
        notice: 'AI suggestions unavailable right now — core trip planning unaffected.',
      },
      { status: 200 }
    );
  }
}
