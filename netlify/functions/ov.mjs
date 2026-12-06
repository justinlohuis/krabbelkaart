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
      stations = j.payload.filter(s => s.land === 'NL' && s.stationType !== 'FACULTATIEF_STATION').map(s => ({ code: s.code, name: s.namen.lang, lat: s.lat, lng: s.lng }));
    }
    const cands = p => { const l = near(p, 3); return l.filter((c, i) => i === 0 || c.d < l[0].d + 1500).slice(0, 2); };
    const A = cands(from), B = cands(to);
    const walkMin = m => Math.max(1, Math.round((m * 1.3) / 80));
    const time = p => p.actualDateTime || p.plannedDateTime;
    const t = u.searchParams.get('t');
    const now = Date.now();
    const pairs = A.flatMap(a => B.map(b => [a, b])).filter(([a, b]) => a.s.code !== b.s.code);
    if (!pairs.length) return Response.json({ error: 'Er ligt geen treinreis tussen deze plekken. Loop of fiets!' }, { status: 422 });
    const results = await Promise.all(pairs.map(async ([a, b]) => {
      const q = new URLSearchParams({ fromStation: a.s.code, toStation: b.s.code });
      if (t) q.set('dateTime', t);
      try { return { a, b, j: await ns('/v3/trips?' + q, key) }; } catch { return { a, b, j: { trips: [] } }; }
    }));
    const trips = results.flatMap(({ a, b, j }) => (j.trips || []).filter(tr => tr.status !== 'CANCELLED').map(tr => {
      const dep = time(tr.legs[0].origin), arr = time(tr.legs.at(-1).destination);
      const wf = walkMin(a.d), wt = walkMin(b.d);
      return {
        from: a.s, to: b.s, walkFrom: Math.round(a.d), walkTo: Math.round(b.d), wf, wt,
        leave: new Date(new Date(dep) - wf * 60000).toISOString(), arrive: new Date(new Date(arr).getTime() + wt * 60000).toISOString(),
        dep, arr, min: tr.actualDurationInMinutes || tr.plannedDurationInMinutes, transfers: tr.transfers,
        price: tr.productFare?.priceInCents ?? null, status: tr.status,
        legs: tr.legs.map(l => ({
          name: l.name, cat: l.product?.shortCategoryName || '', type: l.travelType, dir: l.direction, cancelled: !!l.cancelled,
          from: { name: l.origin.name, time: time(l.origin), track: l.origin.actualTrack || l.origin.plannedTrack || '' },
          to: { name: l.destination.name, time: time(l.destination), track: l.destination.actualTrack || l.destination.plannedTrack || '' },
          line: (l.stops || []).filter(s => !s.passing && s.lat).map(s => [s.lng, s.lat])
        }))
      };
    }))
      .filter(x => new Date(x.leave) >= now - 60000)
      .sort((x, y) => new Date(x.arrive) - new Date(y.arrive))
      .filter((x, i, arr) => arr.findIndex(o => o.dep === x.dep && o.from.code === x.from.code) === i)
      .slice(0, 5)
      .sort((x, y) => new Date(x.leave) - new Date(y.leave));
    return Response.json({ trips }, { headers: { 'cache-control': 'no-store' } });
  } catch (e) {
    return Response.json({ error: 'NS is even niet bereikbaar' }, { status: 502 });
  }
};

export const config = { path: '/api/ov' };
