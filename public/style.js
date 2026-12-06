// Getekende kaartstijl op OpenMapTiles-data (OpenFreeMap)
const INK = '#2f2a24';
const PAPER = '#f6f1e4';
export const C = {
  ink: INK, paper: PAPER,
  park: '#c3e29a', parkEdge: '#7fae55',
  wood: '#a9d47e', water: '#9fd0e0', waterEdge: '#5f9db5',
  building: '#ece2cd', road: '#fffdf7', major: '#ffe08a', path: '#fbf6e8',
  route: '#ff5a36'
};

const name = ['coalesce', ['get', 'name:nl'], ['get', 'name:latin'], ['get', 'name']];
const FONT = ['Patrick Hand Regular'];
const z = (...stops) => ['interpolate', ['exponential', 1.5], ['zoom'], ...stops];

export function buildStyle(origin) {
  return {
    version: 8,
    name: 'Krabbel',
    glyphs: origin + '/fonts/{fontstack}/{range}.pbf',
    sources: {
      omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet', attribution: '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> © <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>' },
      route: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
      pin: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
      ov: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } }
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': PAPER } },
      { id: 'landuse', type: 'fill', source: 'omt', 'source-layer': 'landuse',
        paint: { 'fill-color': ['match', ['get', 'class'],
          'residential', '#f1e9d6', 'cemetery', '#d9e6c0', 'hospital', '#f6dcd4', 'school', '#f3e4c2',
          'university', '#f3e4c2', 'college', '#f3e4c2', 'pitch', '#bfe3a6', 'playground', '#cfe8ae',
          'stadium', '#e3e0c8', 'industrial', '#ebe4d9', 'commercial', '#f3e3d6', 'retail', '#f3e3d6', '#efe7d4'],
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 10, 0.5, 15, 1] } },
      { id: 'landcover', type: 'fill', source: 'omt', 'source-layer': 'landcover',
        paint: { 'fill-color': ['match', ['get', 'class'], 'wood', C.wood, 'grass', C.park, 'farmland', '#e6e9bd',
          'sand', '#f3e3b4', 'wetland', '#c6e2c4', 'ice', '#f2f7fa', 'rock', '#e2dccf', C.park] } },
      { id: 'park', type: 'fill', source: 'omt', 'source-layer': 'park',
        paint: { 'fill-color': C.park, 'fill-opacity': 0.55 } },
      { id: 'trees-wood', type: 'fill', source: 'omt', 'source-layer': 'landcover', minzoom: 13,
        filter: ['==', ['get', 'class'], 'wood'], paint: { 'fill-pattern': 'trees-dense' } },
      { id: 'trees-park', type: 'fill', source: 'omt', 'source-layer': 'landcover', minzoom: 14,
        filter: ['all', ['==', ['get', 'class'], 'grass'], ['in', ['get', 'subclass'], ['literal', ['park', 'garden', 'village_green', 'recreation_ground', 'cemetery']]]],
        paint: { 'fill-pattern': 'trees-sparse' } },
      { id: 'green-edge', type: 'line', source: 'omt', 'source-layer': 'landcover', minzoom: 12,
        filter: ['in', ['get', 'class'], ['literal', ['wood', 'grass']]],
        paint: { 'line-color': C.parkEdge, 'line-width': z(12, 0.6, 18, 2.2), 'line-opacity': 0.8 } },
      { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water',
        filter: ['!=', ['get', 'brunnel'], 'tunnel'], paint: { 'fill-color': C.water } },
      { id: 'water-waves', type: 'fill', source: 'omt', 'source-layer': 'water', minzoom: 11,
        paint: { 'fill-pattern': 'waves' } },
      { id: 'water-edge', type: 'line', source: 'omt', 'source-layer': 'water', minzoom: 9,
        paint: { 'line-color': C.waterEdge, 'line-width': z(9, 0.5, 18, 2.4) } },
      { id: 'waterway', type: 'line', source: 'omt', 'source-layer': 'waterway',
        paint: { 'line-color': C.water, 'line-width': z(10, 0.8, 18, 6) }, layout: { 'line-cap': 'round' } },
      { id: 'building-shadow', type: 'fill', source: 'omt', 'source-layer': 'building', minzoom: 14,
        paint: { 'fill-color': INK, 'fill-opacity': 0.16, 'fill-translate': [2.5, 2.5] } },
      { id: 'building', type: 'fill', source: 'omt', 'source-layer': 'building', minzoom: 14,
        paint: { 'fill-color': C.building } },
      { id: 'building-ink', type: 'line', source: 'omt', 'source-layer': 'building', minzoom: 15,
        paint: { 'line-color': INK, 'line-width': z(15, 0.4, 19, 1.3), 'line-opacity': 0.75 } },
      ...roads(),
      { id: 'border', type: 'line', source: 'omt', 'source-layer': 'boundary',
        filter: ['all', ['<=', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]],
        paint: { 'line-color': '#9a7aa8', 'line-width': z(3, 0.8, 12, 2.5), 'line-dasharray': [3, 2] } },
      // route
      { id: 'route-shadow', type: 'line', source: 'route', paint: { 'line-color': INK, 'line-width': z(10, 7, 18, 16), 'line-opacity': 0.18, 'line-translate': [2, 3] }, layout: { 'line-cap': 'round', 'line-join': 'round' } },
      { id: 'route-case', type: 'line', source: 'route', paint: { 'line-color': INK, 'line-width': z(10, 6, 18, 14) }, layout: { 'line-cap': 'round', 'line-join': 'round' } },
      { id: 'route', type: 'line', source: 'route', paint: { 'line-color': C.route, 'line-width': z(10, 3.5, 18, 9) }, layout: { 'line-cap': 'round', 'line-join': 'round' } },
      { id: 'route-dash', type: 'line', source: 'route', paint: { 'line-color': '#fff3ec', 'line-width': z(10, 0.8, 18, 2), 'line-dasharray': [1, 3], 'line-opacity': 0.9 }, layout: { 'line-cap': 'round', 'line-join': 'round' } },
      // OV
      { id: 'ov-walk', type: 'line', source: 'ov', filter: ['==', ['get', 'kind'], 'walk'],
        paint: { 'line-color': C.route, 'line-width': z(10, 3, 18, 7), 'line-dasharray': [0.1, 1.8] }, layout: { 'line-cap': 'round', 'line-join': 'round' } },
      { id: 'ov-rail-case', type: 'line', source: 'ov', filter: ['==', ['get', 'kind'], 'rail'],
        paint: { 'line-color': INK, 'line-width': z(8, 6, 18, 15) }, layout: { 'line-cap': 'round', 'line-join': 'round' } },
      { id: 'ov-rail', type: 'line', source: 'ov', filter: ['==', ['get', 'kind'], 'rail'],
        paint: { 'line-color': '#ffd23f', 'line-width': z(8, 3.5, 18, 9) }, layout: { 'line-cap': 'round', 'line-join': 'round' } },
      { id: 'ov-ties', type: 'line', source: 'ov', filter: ['==', ['get', 'kind'], 'rail'],
        paint: { 'line-color': INK, 'line-width': z(8, 1, 18, 2.5), 'line-dasharray': [1, 2.5], 'line-opacity': 0.7 } },
      { id: 'ov-stop', type: 'circle', source: 'ov', filter: ['==', ['get', 'kind'], 'stop'],
        paint: { 'circle-radius': 6, 'circle-color': '#fffdf7', 'circle-stroke-color': INK, 'circle-stroke-width': 2.5 } },
      { id: 'ov-stop-name', type: 'symbol', source: 'ov', filter: ['==', ['get', 'kind'], 'stop'],
        layout: { 'text-field': ['get', 'name'], 'text-font': FONT, 'text-size': 15, 'text-anchor': 'left', 'text-offset': [0.9, 0], 'text-allow-overlap': true },
        paint: { 'text-color': INK, 'text-halo-color': PAPER, 'text-halo-width': 2.5 } },
      // labels
      { id: 'water-name', type: 'symbol', source: 'omt', 'source-layer': 'water_name', filter: ['==', ['geometry-type'], 'Point'],
        layout: { 'text-field': name, 'text-font': FONT, 'text-size': 16, 'text-letter-spacing': 0.12 },
        paint: { 'text-color': '#2f6f88', 'text-halo-color': 'rgba(255,255,255,.6)', 'text-halo-width': 1.5 } },
      { id: 'water-name-line', type: 'symbol', source: 'omt', 'source-layer': 'water_name', filter: ['==', ['geometry-type'], 'LineString'],
        layout: { 'text-field': name, 'text-font': FONT, 'text-size': 16, 'text-letter-spacing': 0.12, 'symbol-placement': 'line' },
        paint: { 'text-color': '#2f6f88', 'text-halo-color': 'rgba(255,255,255,.6)', 'text-halo-width': 1.5 } },
      { id: 'waterway-name', type: 'symbol', source: 'omt', 'source-layer': 'waterway', minzoom: 13,
        layout: { 'text-field': name, 'text-font': FONT, 'text-size': 15, 'text-letter-spacing': 0.1, 'symbol-placement': 'line' },
        paint: { 'text-color': '#2f6f88', 'text-halo-color': 'rgba(255,255,255,.6)', 'text-halo-width': 1.5 } },
      { id: 'park-name', type: 'symbol', source: 'omt', 'source-layer': 'park', minzoom: 12,
        filter: ['==', ['geometry-type'], 'Point'],
        layout: { 'text-field': name, 'text-font': FONT, 'text-size': 15, 'text-max-width': 7 },
        paint: { 'text-color': '#3f6d24', 'text-halo-color': C.park, 'text-halo-width': 2 } },
      { id: 'road-name', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 13,
        layout: { 'symbol-placement': 'line', 'text-field': name, 'text-font': FONT,
          'text-size': z(13, 12, 18, 17), 'text-max-angle': 30, 'symbol-spacing': 280 },
        paint: { 'text-color': '#4a4136', 'text-halo-color': PAPER, 'text-halo-width': 2 } },
      { id: 'poi-dot', type: 'circle', source: 'omt', 'source-layer': 'poi', minzoom: 15,
        filter: ['<=', ['get', 'rank'], ['step', ['zoom'], 6, 16, 14, 17, 40]],
        paint: { 'circle-radius': 4.5, 'circle-stroke-width': 1.5, 'circle-stroke-color': INK, 'circle-color': poiColor() } },
      { id: 'poi', type: 'symbol', source: 'omt', 'source-layer': 'poi', minzoom: 15,
        filter: ['<=', ['get', 'rank'], ['step', ['zoom'], 6, 16, 14, 17, 40]],
        layout: { 'text-field': name, 'text-font': FONT, 'text-size': 14, 'text-anchor': 'left', 'text-offset': [0.7, 0], 'text-max-width': 8, 'text-optional': true },
        paint: { 'text-color': '#4a4136', 'text-halo-color': PAPER, 'text-halo-width': 1.8 } },
      { id: 'house', type: 'symbol', source: 'omt', 'source-layer': 'housenumber', minzoom: 18,
        layout: { 'text-field': ['get', 'housenumber'], 'text-font': FONT, 'text-size': 11 },
        paint: { 'text-color': '#8a7b66' } },
      { id: 'place', type: 'symbol', source: 'omt', 'source-layer': 'place',
        filter: ['!', ['in', ['get', 'class'], ['literal', ['continent', 'country', 'state', 'province']]]],
        layout: { 'text-field': name, 'text-font': FONT, 'text-max-width': 8,
          'text-size': ['interpolate', ['linear'], ['zoom'],
            5, ['match', ['get', 'class'], 'city', 15, 'town', 12, 'village', 11, 11],
            10, ['match', ['get', 'class'], 'city', 22, 'town', 15, 'village', 13, 12],
            14, ['match', ['get', 'class'], 'city', 30, 'town', 24, 'village', 19, 16],
            16, ['match', ['get', 'class'], 'city', 30, 'town', 26, 'village', 21, 18]] },
        paint: { 'text-color': INK, 'text-halo-color': PAPER, 'text-halo-width': 2.5 } },
      { id: 'country', type: 'symbol', source: 'omt', 'source-layer': 'place', maxzoom: 8,
        filter: ['in', ['get', 'class'], ['literal', ['country', 'state']]],
        layout: { 'text-field': name, 'text-font': FONT, 'text-size': ['match', ['get', 'class'], 'country', 22, 15], 'text-letter-spacing': 0.15, 'text-max-width': 7 },
        paint: { 'text-color': '#6b5a7a', 'text-halo-color': PAPER, 'text-halo-width': 2 } },
      { id: 'pin', type: 'symbol', source: 'pin', layout: { 'icon-image': 'pin', 'icon-anchor': 'bottom', 'icon-allow-overlap': true } }
    ]
  };
}

function poiColor() {
  return ['match', ['get', 'class'],
    ['restaurant', 'fast_food', 'cafe', 'bar', 'beer', 'ice_cream', 'bakery'], '#ff9f43',
    ['shop', 'grocery', 'clothing_store', 'supermarket'], '#b98cf0',
    ['park', 'garden', 'campsite', 'playground'], '#6cc04a',
    ['museum', 'art_gallery', 'theatre', 'cinema', 'attraction', 'monument', 'castle', 'place_of_worship'], '#ff6b6b',
    ['bus', 'railway', 'tram', 'ferry_terminal', 'harbor', 'bicycle'], '#5aa9e6',
    '#f2d36b'];
}

function roads() {
  const cls = ['get', 'class'];
  const major = ['motorway', 'trunk', 'primary'];
  const mid = ['secondary', 'tertiary'];
  const minor = ['minor', 'service', 'track', 'raceway', 'busway'];
  const W = { 6: [1.2, 0, 0, 0], 8: [1.6, 0.8, 0, 0.3], 12: [3.5, 2.5, 0.3, 0.8], 14: [7, 5.5, 1.5, 2.2], 18: [22, 18, 7, 13] };
  const EXTRA = { 6: 0.3, 8: 0.6, 12: 1.2, 14: 2, 18: 3.4 };
  const widthExpr = (plus) => ['interpolate', ['exponential', 1.5], ['zoom'],
    ...Object.entries(W).flatMap(([zz, [a, b, c, d]]) => [+zz, ['match', cls, major, a + plus(zz), mid, b + plus(zz), 'service', c + plus(zz), d + plus(zz)]])];
  const width = widthExpr(() => 0);
  const caseWidth = widthExpr(zz => EXTRA[zz]);
  const notTunnel = ['!=', ['get', 'brunnel'], 'tunnel'];
  const roadFilter = ['in', cls, ['literal', [...major, ...mid, ...minor]]];
  return [
    { id: 'path-case', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 14,
      filter: ['==', cls, 'path'],
      paint: { 'line-color': '#b7a37f', 'line-width': z(14, 2, 18, 7), 'line-opacity': 0.7 }, layout: { 'line-cap': 'round', 'line-join': 'round' } },
    { id: 'path', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 14,
      filter: ['==', cls, 'path'],
      paint: { 'line-color': C.path, 'line-width': z(14, 1, 18, 5) }, layout: { 'line-cap': 'round', 'line-join': 'round' } },
    { id: 'rail', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 10,
      filter: ['all', ['in', cls, ['literal', ['rail', 'transit']]], notTunnel],
      paint: { 'line-color': '#8c7f70', 'line-width': z(10, 1, 18, 4), 'line-dasharray': [2, 1.5] } },
    { id: 'road-shadow', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 13,
      filter: ['all', roadFilter, notTunnel, ['in', cls, ['literal', [...major, ...mid]]]],
      paint: { 'line-color': INK, 'line-opacity': 0.12, 'line-width': width, 'line-gap-width': 0, 'line-translate': [2, 3] }, layout: { 'line-join': 'round' } },
    { id: 'road-case', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 8,
      filter: ['all', roadFilter, notTunnel],
      paint: { 'line-color': INK, 'line-width': caseWidth,
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 8, 0.35, 13, 0.9] },
      layout: { 'line-cap': 'round', 'line-join': 'round' } },
    { id: 'road', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 5,
      filter: ['all', roadFilter, notTunnel],
      paint: { 'line-color': ['match', cls, major, C.major, mid, '#fff2c4', C.road], 'line-width': width },
      layout: { 'line-cap': 'round', 'line-join': 'round' } },
    { id: 'road-tunnel', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 12,
      filter: ['all', roadFilter, ['==', ['get', 'brunnel'], 'tunnel']],
      paint: { 'line-color': INK, 'line-opacity': 0.35, 'line-width': 1.5, 'line-dasharray': [2, 2] } }
  ];
}

// ---------- Getekende patronen (canvas) ----------
function cnv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function rnd(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

function tree(g, x, y, r) {
  g.fillStyle = 'rgba(47,42,36,.18)';
  g.beginPath(); g.ellipse(x + r * 0.25, y + r * 0.35, r * 1.02, r * 0.95, 0, 0, 7); g.fill();
  g.fillStyle = '#7dba4c';
  g.beginPath();
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * Math.PI * 2, rr = r * (1 + 0.07 * Math.sin(i * 2.3 + x));
    i ? g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath(); g.fill();
  g.save(); g.clip();
  g.fillStyle = '#5f9a37'; g.beginPath(); g.arc(x + r * 0.45, y + r * 0.5, r * 0.95, 0, 7); g.fill();
  g.fillStyle = '#a8d872'; g.beginPath(); g.ellipse(x - r * 0.35, y - r * 0.35, r * 0.38, r * 0.28, -0.6, 0, 7); g.fill();
  g.restore();
  g.strokeStyle = '#33492a'; g.lineWidth = Math.max(1.6, r * 0.12); g.stroke();
}

export function addPatterns(map) {
  const make = (count, size, rmin, rmax, seed) => {
    const S = size * 2, [c, g] = cnv(S, S), R = rnd(seed), pts = [];
    let tries = 0;
    while (pts.length < count && tries++ < 400) {
      const r = (rmin + R() * (rmax - rmin)) * 2, m = r + 6;
      const x = m + R() * (S - 2 * m), y = m + R() * (S - 2 * m);
      if (pts.every(p => Math.hypot(p.x - x, p.y - y) > p.r + r + 4)) pts.push({ x, y, r });
    }
    pts.sort((a, b) => a.y - b.y).forEach(p => tree(g, p.x, p.y, p.r));
    return { width: S, height: S, data: g.getImageData(0, 0, S, S).data };
  };
  const add = (id, img) => { if (!map.hasImage(id)) map.addImage(id, img, { pixelRatio: 2 }); };
  add('trees-sparse', make(3, 150, 9, 14, 7));
  add('trees-dense', make(9, 110, 8, 12, 3));

  // golfjes
  const [c, g] = cnv(160, 120);
  g.strokeStyle = 'rgba(47,110,140,.35)'; g.lineWidth = 2.2; g.lineCap = 'round';
  [[30, 30], [110, 70], [50, 100]].forEach(([x, y]) => {
    g.beginPath(); g.moveTo(x - 14, y);
    g.quadraticCurveTo(x - 7, y - 7, x, y); g.quadraticCurveTo(x + 7, y + 7, x + 14, y); g.stroke();
  });
  add('waves', { width: 160, height: 120, data: g.getImageData(0, 0, 160, 120).data });

  // speld
  const [pc, p] = cnv(64, 84);
  p.fillStyle = 'rgba(47,42,36,.2)'; p.beginPath(); p.ellipse(34, 78, 12, 4, 0, 0, 7); p.fill();
  p.fillStyle = C.route; p.strokeStyle = INK; p.lineWidth = 4;
  p.beginPath(); p.arc(32, 30, 22, Math.PI * 0.8, Math.PI * 2.2); p.lineTo(32, 78); p.closePath(); p.fill(); p.stroke();
  p.fillStyle = PAPER; p.beginPath(); p.arc(32, 30, 8, 0, 7); p.fill(); p.lineWidth = 3; p.stroke();
  add('pin', { width: 64, height: 84, data: p.getImageData(0, 0, 64, 84).data });
}
