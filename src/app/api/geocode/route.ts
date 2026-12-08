import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db/sqlite';

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get('q') ?? '').trim();
  if (!q) {
    return NextResponse.json({ lat: null, lng: null, fallback: true });
  }

  const key = q.toLowerCase();
  const db = getDb();
  const cached = db
    .prepare('SELECT lat, lng, display_name FROM geocode_cache WHERE query = ?')
    .get(key) as { lat: number | null; lng: number | null; display_name: string | null } | undefined;

  if (cached) {
    return NextResponse.json({
      lat: cached.lat,
      lng: cached.lng,
      displayName: cached.display_name,
      cached: true,
      fallback: cached.lat === null,
    });
  }

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
      q
    )}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'TripSplit-HackathonApp/1.0' },
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) {
      throw new Error(`Nominatim HTTP ${res.status}`);
    }
    const data = (await res.json()) as { lat: string; lon: string; display_name: string }[];
    if (data.length > 0) {
      const lat = Number(data[0].lat);
      const lng = Number(data[0].lon);
      db.prepare(
        `INSERT OR REPLACE INTO geocode_cache (query, lat, lng, display_name, updated_at)
         VALUES (?, ?, ?, ?, ?)`
      ).run(key, lat, lng, data[0].display_name, new Date().toISOString());

      return NextResponse.json({
        lat,
        lng,
        displayName: data[0].display_name,
        fallback: false,
      });
    }
    return NextResponse.json({ lat: null, lng: null, fallback: true });
  } catch {
    return NextResponse.json({
      lat: null,
      lng: null,
      fallback: true,
      message: 'Map geocoding unavailable; route list unaffected.',
    });
  }
}
