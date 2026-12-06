import { buildStyle, addPatterns } from './style.js';

const $ = s => document.querySelector(s);
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
const base = new URL('.', location.href).href.replace(/\/$/, '');
const view = store.get('view', { c: [4.8897, 52.3731], z: 15 });

// ---------- papierkorrel ----------
{
  const c = document.createElement('canvas'); c.width = c.height = 220;
  const g = c.getContext('2d'), img = g.createImageData(220, 220);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 200 + Math.random() * 55;
    img.data[i] = v; img.data[i + 1] = v * 0.97; img.data[i + 2] = v * 0.9; img.data[i + 3] = Math.random() * 60;
  }
  g.putImageData(img, 0, 0);
  $('#grain').style.background = `url(${c.toDataURL()})`;
}

// ---------- kaart ----------
const map = new maplibregl.Map({
  container: 'map', style: buildStyle(base), center: view.c, zoom: view.z,
  attributionControl: { compact: true }, maxPitch: 60, dragRotate: true
});
map.touchZoomRotate.enableRotation();
const mapEl = $('#map');
let patternsAdded = false;
const ensurePatterns = () => { if (!patternsAdded) { patternsAdded = true; addPatterns(map); } };
map.on('styleimagemissing', ensurePatterns);
map.on('load', ensurePatterns);
map.on('moveend', () => { const c = map.getCenter(); store.set('view', { c: [c.lng, c.lat], z: map.getZoom() }); });

// kompas
map.on('rotate', () => {
  const b = map.getBearing();
  $('#compass').hidden = Math.abs(b) < 1 && map.getPitch() < 1;
  $('#needle').style.transform = `rotate(${-b}deg)`;
});
$('#compass').onclick = () => map.easeTo({ bearing: 0, pitch: 0 });

// ---------- toast ----------
let toastT;
function toast(msg, ms = 2200) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), ms);
}

// ---------- locatie ----------
const meEl = document.createElement('div'); meEl.className = 'me';
const me = new maplibregl.Marker({ element: meEl });
let pos = null, watchId = null, follow = false;
function startWatch(fly) {
  if (!navigator.geolocation) return toast('Locatie wordt niet ondersteund');
  if (watchId == null) {
    watchId = navigator.geolocation.watchPosition(p => {
      const first = !pos;
      pos = { lng: p.coords.longitude, lat: p.coords.latitude, acc: p.coords.accuracy, heading: p.coords.heading, speed: p.coords.speed };
      me.setLngLat([pos.lng, pos.lat]).addTo(map);
      if (first && fly) map.flyTo({ center: [pos.lng, pos.lat], zoom: Math.max(map.getZoom(), 16) });
      onPosition(pos);
    }, e => { toast(e.code === 1 ? 'Geef toegang tot je locatie in je instellingen' : 'Locatie niet gevonden'); $('#locate').classList.remove('on'); },
    { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 });
  }
}
$('#locate').onclick = () => {
  $('#locate').classList.add('on');
  if (pos) map.flyTo({ center: [pos.lng, pos.lat], zoom: Math.max(map.getZoom(), 16.5), bearing: nav ? map.getBearing() : 0 });
  else { toast('Even zoeken waar je bent…'); startWatch(true); }
  if (nav) follow = true;
};
map.on('dragstart', () => { $('#locate').classList.remove('on'); follow = false; });
if (store.get('geo', false)) startWatch(false);

// ---------- zoeken ----------
const q = $('#q'), results = $('#results');
let searchT, searchId = 0;
q.addEventListener('input', () => {
  $('#clearq').hidden = !q.value;
  clearTimeout(searchT);
  if (q.value.trim().length < 2) { results.hidden = true; return; }
  searchT = setTimeout(search, 280);
});
$('#clearq').onclick = () => { q.value = ''; results.hidden = true; $('#clearq').hidden = true; q.focus(); };
$('#search').onsubmit = e => { e.preventDefault(); clearTimeout(searchT); search(true); };
q.addEventListener('focus', () => { if (results.children.length && q.value) results.hidden = false; });

async function search(pickFirst) {
  const id = ++searchId, c = map.getCenter();
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q.value.trim())}&limit=7&lat=${c.lat}&lon=${c.lng}&location_bias_scale=0.4`;
  try {
    const r = await (await fetch(url)).json();
    if (id !== searchId) return;
    results.replaceChildren();
    const items = r.features.map(f => {
      const p = f.properties;
      const nm = p.name || [p.street, p.housenumber].filter(Boolean).join(' ') || p.city || 'Onbekende plek';
      const sub = [p.name && p.street ? [p.street, p.housenumber].filter(Boolean).join(' ') : '', p.city || p.county, /^(netherlands|nederland)$/i.test(p.country || '') ? '' : p.country].filter(Boolean).filter(x => x !== nm).join(', ');
      return { name: nm, sub, kind: kindNl(p.osm_value), lngLat: f.geometry.coordinates, extent: p.extent };
    });
    if (!items.length) { const li = document.createElement('li'); li.textContent = 'Niets gevonden'; results.append(li); }
    items.forEach(it => {
      const li = document.createElement('li'); li.tabIndex = 0;
      const dot = document.createElement('span'); dot.className = 'dot';
      const t = document.createElement('div'); const b = document.createElement('b'); b.textContent = it.name;
      const s = document.createElement('small'); s.textContent = [it.kind, it.sub].filter(Boolean).join(' · ');
      t.append(b, s); li.append(dot, t);
      li.onclick = () => pick(it);
      li.onkeydown = e => e.key === 'Enter' && pick(it);
      results.append(li);
    });
    results.hidden = false;
    if (pickFirst && items[0]) pick(items[0]);
  } catch { toast('Zoeken lukt nu even niet'); }
}
function pick(it) {
  results.hidden = true; q.blur();
  if (it.extent) map.fitBounds([[it.extent[0], it.extent[3]], [it.extent[2], it.extent[1]]], { padding: { top: 100, bottom: 320, left: 40, right: 40 }, maxZoom: 17 });
  else map.flyTo({ center: it.lngLat, zoom: 16.5, padding: { bottom: 260 } });
  showPlace(it);
}
const KIND = { restaurant: 'Restaurant', cafe: 'Café', bar: 'Bar', pub: 'Kroeg', park: 'Park', museum: 'Museum', city: 'Stad', town: 'Stad', village: 'Dorp',
  station: 'Station', supermarket: 'Supermarkt', school: 'School', church: 'Kerk', house: 'Adres', residential: 'Straat', street: 'Straat',
  attraction: 'Bezienswaardigheid', hotel: 'Hotel', bakery: 'Bakker', fast_food: 'Snackbar', theatre: 'Theater', cinema: 'Bioscoop',
  playground: 'Speeltuin', monument: 'Monument', memorial: 'Gedenkteken', water: 'Water', river: 'Rivier', canal: 'Gracht', suburb: 'Wijk', neighbourhood: 'Buurt' };
const kindNl = v => KIND[v] || (v ? v.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()) : '');

// ---------- plaatskaart ----------
let place = null, wikiId = 0, mode = store.get('mode', 'foot');
const sheet = $('#sheet');
function setPin(ll) { map.getSource('pin')?.setData({ type: 'FeatureCollection', features: ll ? [{ type: 'Feature', geometry: { type: 'Point', coordinates: ll } }] : [] }); }
function showPlace(it) {
  place = it; setPin(it.lngLat);
  $('#pname').textContent = it.name;
  $('#pmeta').textContent = [it.kind, it.sub].filter(Boolean).join(' · ') || ' ';
  $('#wiki').hidden = true;
  if (!nav && !routeData) openSheet(sheet);
  loadWiki(it);
}
function openSheet(el) {
  for (const s of document.querySelectorAll('.sheet')) s.hidden = s !== el;
  document.body.classList.toggle('sheet-open', !!el);
  if (el) requestAnimationFrame(() => document.body.style.setProperty('--sheet-h', el.offsetHeight + 'px'));
}
const sheetRO = new ResizeObserver(() => { const s = [...document.querySelectorAll('.sheet')].find(x => !x.hidden); if (s) document.body.style.setProperty('--sheet-h', s.offsetHeight + 'px'); });
document.querySelectorAll('.sheet').forEach(s => sheetRO.observe(s));
sheet.querySelector('[data-close]').onclick = () => { openSheet(null); setPin(null); place = null; };

for (const b of document.querySelectorAll('.mode')) {
  const on = b.dataset.mode === mode; b.classList.toggle('on', on); b.setAttribute('aria-checked', on);
  b.onclick = () => {
    mode = b.dataset.mode; store.set('mode', mode);
    for (const x of document.querySelectorAll('.mode')) { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); }
  };
}

const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
async function loadWiki(it) {
  const id = ++wikiId, [lng, lat] = it.lngLat, w = $('#wiki');
  try {
    const g = await (await fetch(`https://nl.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord=${lat}|${lng}&gsradius=600&gslimit=12&format=json&origin=*`)).json();
    if (id !== wikiId) return;
    const list = g.query?.geosearch || [], n = norm(it.name);
    const tt = p => norm(p.title.replace(/\(.*\)/, ''));
    const hit = n.length > 2 && (list.find(p => tt(p) === n) || list.find(p => { const t = tt(p); return t.length > 3 && (n.includes(t) || t.includes(n)); }));
    if (hit) return wikiSummary(hit.title, id);
    if (!list.length) return;
    w.replaceChildren();
    const box = document.createElement('div');
    const p = document.createElement('p'); p.textContent = 'Op Wikipedia in de buurt:';
    const near = document.createElement('div'); near.className = 'near';
    list.slice(0, 3).forEach(x => { const c = document.createElement('button'); c.className = 'chip'; c.textContent = x.title; c.onclick = () => wikiSummary(x.title, ++wikiId); near.append(c); });
    box.append(p, near); w.append(box); w.hidden = false;
  } catch {}
}
async function wikiSummary(title, id) {
  const w = $('#wiki');
  try {
    const s = await (await fetch(`https://nl.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`)).json();
    if (id !== wikiId || !s.extract) return;
    w.replaceChildren();
    if (s.thumbnail?.source) { const im = document.createElement('img'); im.src = s.thumbnail.source; im.alt = ''; im.onerror = () => im.remove(); w.append(im); }
    const d = document.createElement('div'); const p = document.createElement('p'); p.textContent = s.extract;
    const a = document.createElement('a'); a.href = s.content_urls?.mobile?.page || `https://nl.wikipedia.org/wiki/${encodeURIComponent(title)}`; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Lees op Wikipedia';
    d.append(p, a); w.append(d); w.hidden = false;
  } catch {}
}

// tikken op de kaart
map.on('click', e => {
  if (nav) return;
  const f = map.queryRenderedFeatures([[e.point.x - 10, e.point.y - 10], [e.point.x + 10, e.point.y + 10]], { layers: ['poi', 'poi-dot', 'park-name', 'place', 'water-name'] })[0];
  if (f) {
    const p = f.properties, nm = p['name:nl'] || p['name:latin'] || p.name;
    const ll = f.geometry.type === 'Point' ? f.geometry.coordinates : [e.lngLat.lng, e.lngLat.lat];
    showPlace({ name: nm, kind: kindNl(p.subclass || p.class), sub: '', lngLat: ll });
  } else if (!sheet.hidden) { openSheet(null); setPin(null); place = null; }
  results.hidden = true; q.blur();
});
// lang drukken = punt kiezen
let pressT;
mapEl.addEventListener('touchstart', e => {
  if (e.touches.length > 1 || nav) return clearTimeout(pressT);
  const t = e.touches[0], r = mapEl.getBoundingClientRect(), pt = [t.clientX - r.left, t.clientY - r.top];
  pressT = setTimeout(() => dropPin(map.unproject(pt)), 550);
}, { passive: true });
['touchend', 'touchmove', 'touchcancel'].forEach(ev => mapEl.addEventListener(ev, () => clearTimeout(pressT), { passive: true }));
map.on('contextmenu', e => !nav && dropPin(e.lngLat));
async function dropPin(ll) {
  navigator.vibrate?.(15);
  const it = { name: 'Gekozen punt', kind: '', sub: `${ll.lat.toFixed(5)}, ${ll.lng.toFixed(5)}`, lngLat: [ll.lng, ll.lat] };
  showPlace(it);
  try {
    const r = await (await fetch(`https://photon.komoot.io/reverse?lat=${ll.lat}&lon=${ll.lng}&limit=1`)).json();
    const p = r.features?.[0]?.properties; if (!p || place !== it) return;
    $('#pname').textContent = it.name = p.name || [p.street, p.housenumber].filter(Boolean).join(' ') || 'Gekozen punt';
    $('#pmeta').textContent = it.sub = [p.city, p.country].filter(Boolean).join(', ');
  } catch {}
}

// ---------- route ----------
let routeData = null, nav = false, demoT = null, offCount = 0;
const PROFILE = { foot: 'routed-foot', bike: 'routed-bike', car: 'routed-car' };

$('#go').onclick = async () => {
  if (!place) return;
  let from = pos;
  if (!from) {
    try { from = await new Promise((ok, no) => navigator.geolocation.getCurrentPosition(p => ok({ lng: p.coords.longitude, lat: p.coords.latitude }), no, { enableHighAccuracy: true, timeout: 8000 })); store.set('geo', true); startWatch(false); }
    catch { const c = map.getCenter(); from = { lng: c.lng, lat: c.lat }; toast('Geen locatie: route vanaf het midden van de kaart', 3200); }
  }
  if (mode === 'ov') return planOV(from, place.lngLat);
  planRoute(from, place.lngLat, true);
};

async function planRoute(from, to, fit) {
  $('#go').textContent = 'Route zoeken…';
  try {
    const url = `https://routing.openstreetmap.de/${PROFILE[mode]}/route/v1/driving/${from.lng},${from.lat};${to[0]},${to[1]}?overview=full&geometries=geojson&steps=true`;
    const r = await (await fetch(url)).json();
    if (r.code !== 'Ok' || !r.routes?.length) throw 0;
    setRoute(r.routes[0]);
    if (fit) {
      const b = new maplibregl.LngLatBounds();
      routeData.coords.forEach(c => b.extend(c));
      map.fitBounds(b, { padding: { top: 110, bottom: 230, left: 50, right: 50 }, maxZoom: 17, bearing: 0, pitch: 0 });
    }
    openSheet($('#bar'));
    return true;
  } catch { toast('Geen route gevonden'); return false; }
  finally { $('#go').textContent = 'Route'; }
}

const R = 6371000, rad = Math.PI / 180;
function xy(c, lat0) { return [c[0] * rad * R * Math.cos(lat0 * rad), c[1] * rad * R]; }
function setRoute(rt) {
  const coords = rt.geometry.coordinates, lat0 = coords[0][1], P = coords.map(c => xy(c, lat0));
  const cum = [0];
  for (let i = 1; i < P.length; i++) cum[i] = cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
  const steps = rt.legs.flatMap(l => l.steps);
  let k = 0;
  const at = steps.map(s => {
    const m = xy(s.maneuver.location, lat0); let best = k, bd = Infinity;
    for (let i = k; i < Math.min(P.length, k + 2000); i++) { const d = Math.hypot(P[i][0] - m[0], P[i][1] - m[1]); if (d < bd) { bd = d; best = i; } if (bd < 0.5) break; }
    k = best; return cum[best];
  });
  routeData = { coords, P, cum, steps, at, total: cum[cum.length - 1], duration: rt.duration, lat0, along: 0, idx: 0 };
  map.getSource('route').setData({ type: 'Feature', geometry: rt.geometry });
  updateBar(0);
}

function fmtDist(m) { return m < 950 ? [String(Math.max(0, Math.round(m / 10) * 10)), 'm'] : [(m / 1000).toFixed(m < 9500 ? 1 : 0).replace('.', ','), 'km']; }
function updateBar(along) {
  const d = routeData, rem = Math.max(0, d.total - along), sec = d.duration * (rem / d.total);
  const [v, u] = fmtDist(rem);
  $('#bdist').textContent = v; $('#bunit').textContent = u;
  $('#bmin').textContent = Math.max(1, Math.round(sec / 60));
  $('#beta').textContent = new Date(Date.now() + sec * 1000).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
}

$('#stop').onclick = endRoute;
function endRoute() {
  stopNav(); routeData = null;
  map.getSource('route').setData({ type: 'FeatureCollection', features: [] });
  if (place) openSheet(sheet); else openSheet(null);
  map.easeTo({ pitch: 0, bearing: 0, padding: { top: 0, bottom: 0, left: 0, right: 0 } });
}


// ---------- OV (trein) ----------
const hm = s => new Date(s).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
const walkMin = m => Math.max(1, Math.round((m * 1.3) / 80));
let ovData = null, ovFrom = null, ovTo = null;
const setOV = f => map.getSource('ov')?.setData({ type: 'FeatureCollection', features: f });
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

async function planOV(from, to) {
  $('#go').textContent = 'Treinen zoeken…';
  try {
    const r = await fetch(`/api/ov?from=${from.lat},${from.lng}&to=${to[1]},${to[0]}`);
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || 'Geen reisadvies');
    ovData = j; ovFrom = from; ovTo = to;
    const wf = walkMin(j.walkFrom), wt = walkMin(j.walkTo), now = Date.now();
    $('#ovtitle').textContent = `${j.from.name} → ${j.to.name}`;
    $('#ovmeta').textContent = `Lopen: ${wf} min naar het station, ${wt} min op de plek van bestemming`;
    const list = $('#ovlist'); list.replaceChildren(); $('#ovlegs').hidden = true;
    const trips = j.trips.filter(t => new Date(t.dep) - now > (wf - 2) * 60000);
    if (!trips.length) list.append(el('li', 'meta', 'Geen treinen meer gevonden die je nog haalt.'));
    trips.forEach((t, i) => {
      const li = el('li'), b = el('button', 'trip');
      const leave = new Date(new Date(t.dep) - wf * 60000), arrive = new Date(new Date(t.arr).getTime() + wt * 60000);
      const total = Math.round((arrive - leave) / 60000);
      b.append(el('span', 'tt hand', `${hm(leave)} – ${hm(arrive)}`), el('span', 'pr', t.price != null ? '€' + (t.price / 100).toFixed(2).replace('.', ',') : ''));
      const sm = el('small', t.status !== 'NORMAL' ? 'bad' : '', `${total} min · ${t.transfers ? t.transfers + '× overstappen' : 'direct'}${t.status !== 'NORMAL' ? ' · let op: wijziging' : ''}`);
      b.append(sm);
      const chips = el('div', 'chips');
      chips.append(el('span', 'walk', wf + "'"));
      t.legs.filter(l => l.type !== 'WALK').forEach(l => chips.append(el('span', '', l.cat || 'OV')));
      chips.append(el('span', 'walk', wt + "'"));
      b.append(chips);
      b.onclick = () => pickTrip(i, trips, b);
      li.append(b); list.append(li);
    });
    openSheet($('#ovsheet'));
    if (trips[0]) pickTrip(0, trips, list.querySelector('.trip'));
  } catch (e) { toast(e.message || 'Geen reisadvies', 3200); }
  finally { $('#go').textContent = 'Route'; }
}

async function pickTrip(i, trips, btn) {
  document.querySelectorAll('.trip').forEach(x => x.classList.toggle('on', x === btn));
  const t = trips[i], j = ovData, wf = walkMin(j.walkFrom), wt = walkMin(j.walkTo);
  const rail = t.legs.filter(l => l.line.length > 1).map(l => ({ type: 'Feature', properties: { kind: 'rail' }, geometry: { type: 'LineString', coordinates: l.line } }));
  const stops = [j.from, j.to].map(s => ({ type: 'Feature', properties: { kind: 'stop', name: s.name }, geometry: { type: 'Point', coordinates: [s.lng, s.lat] } }));
  t.legs.slice(0, -1).forEach(l => { const c = l.line.at(-1); if (c) stops.push({ type: 'Feature', properties: { kind: 'stop', name: l.to.name }, geometry: { type: 'Point', coordinates: c } }); });
  const straight = (a, b) => ({ type: 'Feature', properties: { kind: 'walk' }, geometry: { type: 'LineString', coordinates: [a, b] } });
  const walks = [straight([ovFrom.lng, ovFrom.lat], [j.from.lng, j.from.lat]), straight([j.to.lng, j.to.lat], ovTo)];
  setOV([...walks, ...rail, ...stops]);
  const b = new maplibregl.LngLatBounds([ovFrom.lng, ovFrom.lat], [ovFrom.lng, ovFrom.lat]);
  b.extend(ovTo); rail.forEach(f => f.geometry.coordinates.forEach(c => b.extend(c)));
  map.fitBounds(b, { padding: { top: 90, bottom: Math.min(innerHeight * 0.62, 480), left: 40, right: 40 }, maxZoom: 16, bearing: 0, pitch: 0 });

  // stappen
  const ol = $('#ovlegs'); ol.replaceChildren(); ol.hidden = false;
  const row = (time, railCls, title, sub) => {
    const li = el('li'); li.append(el('span', 't', time || ''));
    const mid = el('span'); mid.append(el('span', 'dot')); if (railCls != null) mid.append(el('span', 'rail ' + railCls)); li.append(mid);
    const txt = el('span'); txt.append(el('b', '', title)); if (sub) txt.append(el('div', 'sub', sub)); li.append(txt); return li;
  };
  ol.append(row(hm(new Date(new Date(t.dep) - wf * 60000)), 'walk', 'Vertrek', `Loop ${wf} min naar ${j.from.name}`));
  t.legs.forEach(l => {
    if (l.type === 'WALK') return;
    ol.append(row(hm(l.from.time), '', `${l.from.name}${l.from.track ? ' · spoor ' + l.from.track : ''}`, `${l.name} richting ${l.dir}${l.cancelled ? ' · vervalt!' : ''}`));
  });
  const last = t.legs.filter(l => l.type !== 'WALK').at(-1);
  ol.append(row(hm(last.to.time), 'walk', `${last.to.name}${last.to.track ? ' · spoor ' + last.to.track : ''}`, `Loop ${wt} min naar ${place?.name || 'je bestemming'}`));
  ol.append(row(hm(new Date(new Date(t.arr).getTime() + wt * 60000)), null, 'Aankomst', ''));

  // echte looproutes erbij
  try {
    const foot = async (a, c) => { const r = await (await fetch(`https://routing.openstreetmap.de/routed-foot/route/v1/driving/${a[0]},${a[1]};${c[0]},${c[1]}?overview=full&geometries=geojson`)).json(); return r.routes?.[0]?.geometry; };
    const [g1, g2] = await Promise.all([foot([ovFrom.lng, ovFrom.lat], [j.from.lng, j.from.lat]), foot([j.to.lng, j.to.lat], ovTo)]);
    if (ovData !== j) return;
    setOV([g1 ? { type: 'Feature', properties: { kind: 'walk' }, geometry: g1 } : walks[0], g2 ? { type: 'Feature', properties: { kind: 'walk' }, geometry: g2 } : walks[1], ...rail, ...stops]);
  } catch {}
}
$('#ovclose').onclick = () => { ovData = null; setOV([]); openSheet(place ? sheet : null); };

// ---------- navigatie ----------
$('#start').onclick = () => {
  if (!pos) { toast('Zet je locatie aan, of probeer een proefrit', 3000); startWatch(false); return; }
  beginNav(false);
};
$('#demo').onclick = () => beginNav(true);

function beginNav(demo) {
  nav = true; follow = true; offCount = 0;
  document.body.classList.add('nav');
  $('#search').hidden = true; results.hidden = true; $('#turn').hidden = false;
  routeData.along = 0; routeData.idx = 0;
  if (demo) {
    let along = 0; const speed = { foot: 1.4, bike: 4.5, car: 11 }[mode] * 6;
    const tick = () => {
      along = Math.min(routeData.total, along + speed * 0.4);
      const c = pointAt(along);
      pos = { lng: c[0], lat: c[1], demo: true };
      me.setLngLat(c).addTo(map);
      onPosition(pos, along);
    };
    demoT = setInterval(tick, 400); tick();
  } else onPosition(pos);
}
function stopNav() {
  nav = false; clearInterval(demoT); demoT = null;
  if (pos?.demo) { pos = null; me.remove(); }
  document.body.classList.remove('nav');
  $('#search').hidden = false; $('#turn').hidden = true;
}

function pointAt(along) {
  const { cum, coords } = routeData; let i = 1;
  while (i < cum.length - 1 && cum[i] < along) i++;
  const t = cum[i] === cum[i - 1] ? 0 : (along - cum[i - 1]) / (cum[i] - cum[i - 1]);
  const a = coords[i - 1], b = coords[i];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}
function project(p) {
  const d = routeData, m = xy([p.lng, p.lat], d.lat0);
  let best = { dist: Infinity, along: d.along, i: d.idx };
  const from = Math.max(1, d.idx - 5), to = Math.min(d.P.length, d.idx + 400);
  for (let i = from; i < to; i++) {
    const A = d.P[i - 1], B = d.P[i], dx = B[0] - A[0], dy = B[1] - A[1], L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, ((m[0] - A[0]) * dx + (m[1] - A[1]) * dy) / L)) : 0;
    const x = A[0] + dx * t, y = A[1] + dy * t, dist = Math.hypot(m[0] - x, m[1] - y);
    if (dist < best.dist) best = { dist, along: d.cum[i - 1] + Math.sqrt(L) * t, i: i - 1 };
  }
  return best;
}
function bearingAt(along) {
  const a = pointAt(along), b = pointAt(Math.min(routeData.total, along + 25));
  const y = Math.sin((b[0] - a[0]) * rad) * Math.cos(b[1] * rad);
  const x = Math.cos(a[1] * rad) * Math.sin(b[1] * rad) - Math.sin(a[1] * rad) * Math.cos(b[1] * rad) * Math.cos((b[0] - a[0]) * rad);
  return Math.atan2(y, x) / rad;
}

async function onPosition(p, demoAlong) {
  if (!nav || !routeData) return;
  const d = routeData;
  let along;
  if (demoAlong != null) along = demoAlong;
  else {
    const pr = project(p);
    if (pr.dist > 45) {
      if (++offCount >= 3) { offCount = 0; toast('Nieuwe route…'); const ok = await planRoute(p, d.coords[d.coords.length - 1], false); if (ok) { routeData.along = 0; onPosition(p); } return; }
    } else offCount = 0;
    along = pr.along; d.idx = pr.i;
  }
  d.along = along;
  const rem = d.total - along;
  updateBar(along);
  if (rem < 15) { toast('Je bent er!', 3000); endRoute(); return; }
  let n = d.at.findIndex((a, i) => i > 0 && a > along + 3);
  if (n < 0) n = d.steps.length - 1;
  const s = d.steps[n];
  const [v, u] = fmtDist(d.at[n] - along);
  $('#tdist').textContent = `${v} ${u}`;
  $('#ttext').textContent = instruction(s);
  drawArrow(s);
  const nx = d.steps[n + 1];
  $('#tnext').textContent = nx ? 'Daarna: ' + instruction(nx).toLowerCase() : '';
  if (follow) map.easeTo({ center: [p.lng, p.lat], bearing: bearingAt(along), zoom: mode === 'car' ? 16.5 : 17.5, pitch: 50,
    padding: { top: 200, bottom: 160, left: 0, right: 0 }, duration: demoAlong != null ? 400 : 900, easing: t => t });
}

const MOD = { right: 'Sla rechtsaf', left: 'Sla linksaf', 'slight right': 'Houd rechts', 'slight left': 'Houd links', 'sharp right': 'Sla scherp rechtsaf',
  'sharp left': 'Sla scherp linksaf', straight: 'Ga rechtdoor', uturn: 'Keer om' };
function instruction(s) {
  const m = s.maneuver, nm = s.name || s.ref || '';
  switch (m.type) {
    case 'depart': return nm ? `Vertrek via ${nm}` : 'Vertrek';
    case 'arrive': return 'Je bent op je bestemming';
    case 'roundabout': case 'rotary': case 'roundabout turn':
      return `Neem op de rotonde afslag ${m.exit || 1}` + (nm ? ` naar ${nm}` : '');
    case 'exit roundabout': case 'exit rotary': return nm ? `Verlaat de rotonde naar ${nm}` : 'Verlaat de rotonde';
    case 'new name': case 'continue': return m.modifier && m.modifier !== 'straight' ? `${MOD[m.modifier] || 'Ga verder'}${nm ? ' naar ' + nm : ''}` : nm ? `Ga verder op ${nm}` : 'Ga rechtdoor';
    default: return `${MOD[m.modifier] || 'Ga verder'}${nm ? ' naar ' + nm : ''}`;
  }
}
function drawArrow(s) {
  const m = s.maneuver, mod = m.modifier || 'straight', a = $('#arrow');
  let d;
  if (m.type === 'arrive') d = 'M14 42V8M14 10h20l-5 7 5 7H14';
  else if (/roundabout|rotary/.test(m.type)) d = 'M24 44V32M24 32a8 8 0 1 1 6-3M30 21v8h-8';
  else if (mod === 'uturn') d = 'M30 42V20a8 8 0 0 0-16 0v12M8 26l6 7 6-7';
  else if (/slight/.test(mod)) d = 'M20 42V28L33 15M23 14h11v11';
  else if (/right|left/.test(mod)) d = 'M16 42V26q0-8 8-8h14M31 11l7 7-7 7';
  else d = 'M24 42V8M15 17l9-9 9 9';
  const flip = /left/.test(mod) ? ' transform="matrix(-1 0 0 1 48 0)"' : '';
  a.innerHTML = `<path d="${d}"${flip}/>`;
}

// ---------- PWA ----------
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
