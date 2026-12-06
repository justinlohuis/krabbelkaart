// OV-reisadvies via de NS Reisinformatie API (station tot station).
// De API-sleutel staat als NS_API_KEY in Netlify, nooit in de code.
const NS = 'https://gateway.apiportal.ns.nl/reisinformatie-api/api';
let stations = null;

async function ns(path, key) {
  const r = await fetch(NS + path, { headers: { 'Ocp-Apim-Subscription-Key': key } });
  if (!r.ok) throw new Error(`NS ${r.status}`);
  return r.json();
}
const dist = (a, b) => {
  const R = 6371000, rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad), y = (b.lat - a.lat) * rad;
  return Math.hypot(x, y) * R;
};
const near = (p, n = 1) => stations.map(s => ({ s, d: dist(p, s) })).sort((a, b) => a.d - b.d).slice(0, n);
const parse = s => { const [lat, lng] = (s || '').split(',').map(Number); return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null; };

export default async (req) => {
  const key = Netlify.env.get('NS_API_KEY');
  if (!key) return Response.json({ error: 'OV is nog niet ingesteld' }, { status: 500 });
  const u = new URL(req.url);
  const from = parse(u.searchParams.get('from')), to = parse(u.searchParams.get('to'));
  if (!from || !to) return Response.json({ error: 'from en to nodig' }, { status: 400 });
  try {
    if (!stations) {
      const j = await ns('/v2/stations', key);
      stations = j.payload.filter(s => s.land === 'NL').map(s => ({ code: s.code, name: s.namen.lang, lat: s.lat, lng: s.lng }));
    }
    const [a] = near(from), [b] = near(to);
    if (a.s.code === b.s.code) return Response.json({ error: 'Er ligt geen treinreis tussen deze plekken. Loop of fiets!' }, { status: 422 });
    const t = u.searchParams.get('t');
    const q = new URLSearchParams({ fromStation: a.s.code, toStation: b.s.code });
    if (t) q.set('dateTime', t);
    const j = await ns('/v3/trips?' + q, key);
    const time = p => p.actualDateTime || p.plannedDateTime;
    const trips = (j.trips || []).filter(tr => tr.status !== 'CANCELLED').slice(0, 5).map(tr => ({
      dep: time(tr.legs[0].origin), arr: time(tr.legs.at(-1).destination),
      min: tr.actualDurationInMinutes || tr.plannedDurationInMinutes, transfers: tr.transfers,
      price: tr.productFare?.priceInCents ?? null, status: tr.status,
      legs: tr.legs.map(l => ({
        name: l.name, cat: l.product?.shortCategoryName || '', type: l.travelType, dir: l.direction, cancelled: !!l.cancelled,
        from: { name: l.origin.name, time: time(l.origin), track: l.origin.actualTrack || l.origin.plannedTrack || '' },
        to: { name: l.destination.name, time: time(l.destination), track: l.destination.actualTrack || l.destination.plannedTrack || '' },
        line: (l.stops || []).filter(s => !s.passing && s.lat).map(s => [s.lng, s.lat])
      }))
    }));
    return Response.json({ from: a.s, to: b.s, walkFrom: Math.round(a.d), walkTo: Math.round(b.d), trips },
      { headers: { 'cache-control': 'no-store' } });
  } catch (e) {
    return Response.json({ error: 'NS is even niet bereikbaar' }, { status: 502 });
  }
};

export const config = { path: '/api/ov' };
