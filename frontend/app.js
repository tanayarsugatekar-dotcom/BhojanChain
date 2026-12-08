'use strict';
/* BhojanChain web app – vanilla JS, no build step. */

const API = (new URLSearchParams(location.search).get('api') || window.BHOJAN_API || '').replace(/\/$/, '') + '/api';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

const KIND = {
  MARKET_VENDOR: { label: 'Market vendor', icon: '🧺', donor: true },
  WEDDING_VENUE: { label: 'Wedding venue', icon: '💒', donor: true },
  RESTAURANT: { label: 'Restaurant / dhaba', icon: '🍽️', donor: true },
  NGO: { label: 'NGO / shelter', icon: '🤝', donor: false },
  INDIVIDUAL: { label: 'Person / family in need', icon: '🙏', donor: false },
};
const FRESH_LABEL = { FRESH: '🟢 Fresh', USE_SOON: '🟡 Use soon', URGENT: '🔴 Use now', EXPIRED: '⚫ Expired' };

const S = {
  catalog: null,
  areas: [],
  ride: { from: '', to: '', kg: 20 },
  me: store.get('bc_me', null),
  admin: store.get('bc_admin', null),
  theme: store.get('bc_theme', null),
  loc: store.get('bc_loc', null),
  tab: 'find',
  f: { radius: 10, group: '', veg: false, free: false, sort: 'auto' },
  net: { kind: '', radius: 15 },
  routeSelection: [],
};

/* ------------------------------------------------------------ helpers */
async function api(path, opts = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (S.me) headers['X-Org-Token'] = S.me.token;
  if (S.admin) headers['X-Admin-Token'] = S.admin;
  let r;
  try { r = await fetch(API + path, { ...opts, headers }); }
  catch { throw new Error('Cannot reach the server. Check your connection.'); }
  if (r.status === 401 && S.me && !path.startsWith('/login')) { // saved session no longer valid
    S.me = null; store.del('bc_me'); updateHeader(); toast('Please log in again', true);
  }
  if (!r.ok) {
    let m = `Request failed (${r.status})`;
    try { const j = await r.json(); if (j.detail) m = typeof j.detail === 'string' ? j.detail : JSON.stringify(j.detail); } catch { /* keep default */ }
    throw new Error(m);
  }
  return r.json();
}
function downloadDailyReportCsv(report) {
  const columns = [
    ['report_date', 'Report date (IST)'],
    ['generated_at', 'Generated at (UTC)'],
    ['new_accounts', 'New accounts'],
    ['new_listings', 'New listings'],
    ['reservations', 'Reservations'],
    ['picked_up', 'Picked up'],
    ['cancelled', 'Cancelled'],
  ];
  const csvCell = value => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const csv = [
    columns.map(([, label]) => csvCell(label)).join(','),
    columns.map(([key]) => csvCell(report[key])).join(','),
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `bhojanchain-daily-report-${report.report_date}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function downloadAnalyticsCsv(report) {
  const rows = [['Section', 'Period or food', 'Metric', 'Value', 'Unit']];
  const summary = report.summary;
  for (const [label, value] of [
    ['Total donors', summary.total_donors],
    ['Total NGOs', summary.total_ngos],
    ['Total listings', summary.total_listings],
    ['Completed reservations', summary.completed_reservations],
  ]) rows.push(['All time', '', label, value, '']);
  summary.quantity_rescued_by_unit.forEach(item =>
    rows.push(['All time', '', 'Quantity rescued', item.quantity, item.unit]));
  report.buckets.forEach(bucket => {
    rows.push(['Trend', bucket.period, 'New donors', bucket.new_donors, 'accounts']);
    rows.push(['Trend', bucket.period, 'New NGOs', bucket.new_ngos, 'accounts']);
    rows.push(['Trend', bucket.period, 'New listings', bucket.new_listings, 'listings']);
    rows.push(['Trend', bucket.period, 'Completed reservations', bucket.completed_reservations, 'reservations']);
    bucket.quantity_rescued_by_unit.forEach(item =>
      rows.push(['Trend', bucket.period, 'Quantity rescued', item.quantity, item.unit]));
  });
  report.food_distribution.forEach(item => {
    rows.push(['Food distribution', item.item_key, 'Completed reservations', item.completed_reservations, item.unit]),
    rows.push(['Food distribution', item.item_key, 'Quantity rescued', item.quantity_rescued, item.unit]);
  });
  const csvCell = value => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const csv = rows.map(row => row.map(csvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `bhojanchain-${report.period}-analytics.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function analyticsBarChart(entries, valueKey, labelFor, title) {
  if (!entries.length) return '<p class="muted small">No records in this range.</p>';
  const width = 640, height = 220, left = 32, bottom = 38, top = 14;
  const plotHeight = height - top - bottom;
  const maxValue = Math.max(1, ...entries.map(entry => Number(entry[valueKey]) || 0));
  const step = (width - left - 12) / entries.length;
  const labelStep = Math.max(1, Math.ceil(entries.length / 8));
  const bars = entries.map((entry, index) => {
    const value = Number(entry[valueKey]) || 0;
    const barHeight = Math.max(value ? 2 : 0, plotHeight * value / maxValue);
    const x = left + index * step + step * 0.16;
    const y = top + plotHeight - barHeight;
    const label = labelFor(entry);
    return `<g><title>${esc(label)}: ${value}</title><rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(1, step * 0.68).toFixed(1)}" height="${barHeight.toFixed(1)}" rx="3" class="chart-bar"></rect>${index % labelStep === 0 ? `<text x="${(x + step * 0.34).toFixed(1)}" y="${height - 12}" text-anchor="middle" class="chart-label">${esc(label)}</text>` : ''}</g>`;
  }).join('');
  return `<h4>${esc(title)}</h4><div class="chart-scroll"><svg class="analytics-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">${bars}</svg></div>`;
}
let toastTimer;
function toast(msg, err = false) {
  const t = $('#toast'); t.textContent = msg; t.className = 'show' + (err ? ' err' : '');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.className = ''; }, 3800);
}
const minsLeft = iso => Math.floor((Date.parse(iso) - Date.now()) / 60000);
function fmtDur(mins) {
  mins = Math.max(0, Math.round(mins));
  if (mins < 60) return `${mins} min`;
  if (mins < 48 * 60) { const h = Math.floor(mins / 60), m = mins % 60; return m ? `${h}h ${m}m` : `${h}h`; }
  return `${Math.round(mins / 1440)} days`;
}
const clock = iso => new Date(iso).toLocaleString([], { hour: 'numeric', minute: '2-digit', ...(minsLeft(iso) > 18 * 60 ? { day: 'numeric', month: 'short' } : {}) });
const phoneLink = p => `tel:${String(p || '').replace(/[^\d+]/g, '')}`;
const num = n => (Math.round(n * 100) / 100).toString();
function freshClass(mins, total) {
  if (mins <= 0) return 'EXPIRED';
  if (mins <= 90) return 'URGENT';
  if (mins <= 360 && (total == null || mins < total * 0.5)) return 'USE_SOON';
  return 'FRESH';
}
// --- Haversine distance algorithm: start ---
const hav = (a, b, c, d) => { const r = Math.PI / 180, dp = (c - a) * r, dl = (d - b) * r;
  const x = Math.sin(dp / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dl / 2) ** 2; return 2 * 6371.0088 * Math.asin(Math.sqrt(x)); };
// --- Haversine distance algorithm: end ---
let areasByName = [];
async function loadAreas() {
  try {
    S.areas = (await api('/areas')).areas;
    areasByName = [...S.areas].sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    S.areas = [];
    areasByName = [];
  }
}
// --- Binary Search algorithm: start ---
function areaByName(name) {
  let low = 0, high = areasByName.length - 1;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const comparison = areasByName[middle].name.localeCompare(name);
    if (comparison === 0) return areasByName[middle];
    if (comparison < 0) low = middle + 1;
    else high = middle - 1;
  }
  return undefined;
}
// --- Binary Search algorithm: end ---
// --- Linear nearest-area search: start ---
function nearestArea(lat, lng) {
  let best = null, bd = Infinity;
  for (const a of S.areas) { const d = hav(lat, lng, a.lat, a.lng); if (d < bd) { bd = d; best = a; } }
  return best ? { area: best, km: bd } : null;
}
// --- Linear nearest-area search: end ---

/* ------------------------------------------------------------ ride cost estimate (Rapido / Uber style) */
/* Edit these numbers to match the fares you see in the apps in Belagavi. Fare = base (covers baseKm) + perKm beyond it + booking fee. */
const RIDE = [
  { key: 'rapido_bike', name: 'Rapido Bike', icon: '🏍️', base: 25, baseKm: 2, perKm: 8, fee: 5, maxKg: 15 },
  { key: 'rapido_auto', name: 'Rapido Auto', icon: '🛺', base: 35, baseKm: 2, perKm: 16, fee: 5, maxKg: 100 },
  { key: 'uber_auto', name: 'Uber Auto', icon: '🛺', base: 40, baseKm: 2, perKm: 17, fee: 6, maxKg: 100 },
  { key: 'uber_go', name: 'Uber Go (cab)', icon: '🚕', base: 60, baseKm: 2, perKm: 13, fee: 8, maxKg: 120 },
];
const ROAD_FACTOR = 1.35; // road distance is longer than the straight line
const KG_PER = { kg: 1, litres: 1, plates: 0.4, pieces: 0.08 };
const toKg = (q, u) => q * (KG_PER[u] || 1);
const roadKm = (a, b, c, d) => Math.max(0.5, hav(a, b, c, d) * ROAD_FACTOR);
const round5 = x => Math.max(5, Math.round(x / 5) * 5);
function rideFares(km) {
  return RIDE.map(r => { const f = r.base + Math.max(0, km - r.baseKm) * r.perKm + r.fee; return { ...r, lo: round5(f * 0.9), hi: round5(f * 1.2) }; });
}
// --- Greedy ride-selection algorithm: start ---
function greedyBestRide(fares, kg) {
  let best = null;
  for (const fare of fares) {
    if (kg <= fare.maxKg && (!best || fare.lo < best.lo)) best = fare;
  }
  return best;
}
// --- Greedy ride-selection algorithm: end ---
function rideHTML(km, kg) {
  const fares = rideFares(km), best = greedyBestRide(fares, kg);
  return `<div class="ride"><div class="small"><b>🛵 Pickup ride estimate</b> · ${km.toFixed(1)} km by road · about ${kg < 10 ? kg.toFixed(1) : Math.round(kg)} kg</div>
    <table>${fares.map(f => `<tr class="${best && best.key === f.key ? 'best' : ''}"><td>${f.icon} ${f.name}</td><td>₹${f.lo}–${f.hi}</td><td class="hint">${kg > f.maxKg ? 'too much load' : best && best.key === f.key ? 'cheapest that fits' : 'fits'}</td></tr>`).join('')}</table>
    <p class="hint" style="margin:6px 0 0">Estimate only, from typical Karnataka city fares. Rapido and Uber do not publish rate cards and prices change with time and demand, so check the app for the real fare.${best ? '' : ' This load is too big for one ride; split it or use a pickup van.'}</p></div>`;
}
const myPoint = () => (S.me && S.me.lat != null ? { lat: S.me.lat, lng: S.me.lng } : S.loc);
function rideBlock(lat, lng, kg) {
  const o = myPoint(); if (!o || lat == null) return '';
  return rideHTML(roadKm(o.lat, o.lng, lat, lng), kg);
}

const isDonor = () => S.me && KIND[S.me.kind]?.donor;

const dlg = $('#dlg');
function openDlg(html) { $('#dlgBody').innerHTML = html; if (!dlg.open) dlg.showModal(); return $('#dlgBody'); }
function closeDlg() { if (dlg.open) dlg.close(); }
dlg.addEventListener('click', e => { if (e.target === dlg) closeDlg(); });

function updateHeader() {
  $('#locLabel').textContent = S.loc ? S.loc.label : 'Set location';
  $('#meLabel').textContent = S.me ? `${KIND[S.me.kind].icon} ${S.me.name}` : 'Log in / Sign up';
}
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const dark = theme === 'dark';
  $('#themeBtn').innerHTML = `<span aria-hidden="true">${dark ? '☀️' : '🌙'}</span><span class="theme-label">${dark ? 'Light mode' : 'Dark mode'}</span>`;
  $('#themeBtn').setAttribute('aria-label', `Switch to ${dark ? 'light' : 'dark'} mode`);
  $('meta[name="theme-color"]').content = dark ? '#0f1712' : '#1f6f3f';
}
applyTheme(S.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
$('#themeBtn').onclick = () => {
  S.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  store.set('bc_theme', S.theme);
  applyTheme(S.theme);
};

function initializeLeaflet(container, center, zoom = 15, status = null) {
  if (!window.L) throw new Error('Map library is unavailable. Check your connection and try again.');
  const map = L.map(container).setView(center, zoom);
  const tiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors',
  }).addTo(map);
  let tileErrorShown = false;
  tiles.on('tileerror', () => {
    if (status && !tileErrorShown) {
      tileErrorShown = true;
      status.textContent = 'Map tiles are unavailable. Saved coordinates are still available.';
    }
  });
  return map;
}
function pinIcon(type) {
  return L.divIcon({
    className: '',
    html: `<span class="map-pin ${type}"></span>`,
    iconSize: [18, 24],
    iconAnchor: [9, 22],
  });
}
function addMapMarker(map, point, type) {
  const marker = L.marker([point.lat, point.lng], { icon: pinIcon(type) }).addTo(map);
  marker.bindPopup(`<b>${esc(point.name)}</b>${point.address ? `<br>${esc(point.address)}` : ''}`);
  return marker;
}
function initializeRouteMap(container, status, pickup, drop = null, routeButton = null) {
  const validPoint = p => p && Number.isFinite(+p.lat) && Number.isFinite(+p.lng);
  if (!validPoint(pickup) || (drop && !validPoint(drop))) {
    if (routeButton) routeButton.disabled = true;
    status.textContent = 'The saved location coordinates are unavailable.';
    return;
  }
  try {
    const points = [pickup, ...(drop ? [drop] : [])];
    const center = [points.reduce((sum, p) => sum + +p.lat, 0) / points.length,
      points.reduce((sum, p) => sum + +p.lng, 0) / points.length];
    const map = initializeLeaflet(container, center, 15, status);
    requestAnimationFrame(() => map.invalidateSize());
    addMapMarker(map, pickup, 'pickup');
    if (!drop) {
      status.textContent = 'Pickup point shown from the saved donor coordinates.';
      return;
    }
    addMapMarker(map, drop, 'drop');
    map.fitBounds(points.map(p => [+p.lat, +p.lng]), { padding: [28, 28], maxZoom: 15 });
    status.textContent = 'Pickup and drop-off points are marked. Request a road route when ready.';
    if (routeButton) routeButton.onclick = async () => {
      routeButton.disabled = true;
      status.textContent = 'Calculating a road route…';
      const url = `https://router.project-osrm.org/route/v1/driving/${pickup.lng},${pickup.lat};${drop.lng},${drop.lat}?overview=full&geometries=geojson&steps=false`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error('Route service unavailable');
        const data = await response.json();
        const route = data.routes && data.routes[0];
        if (!route || !route.geometry || !route.geometry.coordinates.length) throw new Error('No road route found');
        const line = L.geoJSON(route.geometry, { style: { color: '#159447', weight: 5, opacity: 0.8 } }).addTo(map);
        map.fitBounds(line.getBounds(), { padding: [28, 28], maxZoom: 15 });
        status.textContent = `Road route: ${(route.distance / 1000).toFixed(1)} km · about ${Math.round(route.duration / 60)} min.`;
      } catch {
        status.textContent = 'Road route is unavailable right now. Locations are shown without an estimated route or distance.';
      } finally {
        clearTimeout(timeout);
        routeButton.disabled = false;
      }
    };
  } catch (error) {
    if (routeButton) routeButton.disabled = true;
    status.textContent = error.message;
  }
}

/* ------------------------------------------------------------ freshness widget */
function freshHTML(l) {
  const mins = minsLeft(l.expires_at), cls = freshClass(mins, l.total_shelf_minutes);
  const pct = Math.max(0, Math.min(100, (mins / Math.max(1, l.total_shelf_minutes)) * 100));
  const storage = l.storage === 'COLD' ? '❄️ kept cold' : '🌡️ room temp / hot-held';
  return `<div class="fresh ${cls}" data-exp="${esc(l.expires_at)}" data-total="${l.total_shelf_minutes}">
    <div class="t"><span class="lbl">${FRESH_LABEL[cls]}</span><span class="left">${mins > 0 ? fmtDur(mins) + ' of safe time left' : 'Past safe time'}</span></div>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <div class="hint">Safe to eat until <b>${esc(clock(l.expires_at))}</b> · ${storage}</div></div>`;
}
function tick() {
  $$('.fresh[data-exp]').forEach(el => {
    const mins = minsLeft(el.dataset.exp), total = +el.dataset.total, cls = freshClass(mins, total);
    el.className = `fresh ${cls}`;
    $('.lbl', el).textContent = FRESH_LABEL[cls];
    $('.left', el).textContent = mins > 0 ? fmtDur(mins) + ' of safe time left' : 'Past safe time';
    $('.bar i', el).style.width = Math.max(0, Math.min(100, mins / Math.max(1, total) * 100)) + '%';
    if (mins <= 0) $$('[data-reserve]', el.closest('.card')).forEach(b => { b.disabled = true; b.textContent = 'Expired'; });
  });
}
setInterval(tick, 20000);

/* ------------------------------------------------------------ location */
function setLoc(lat, lng, label, then) {
  S.loc = { lat, lng, label }; store.set('bc_loc', S.loc); updateHeader(); closeDlg();
  if (then) then(); else render();
}
function openLoc(then) {
  const b = openDlg(`<h2>📍 Where are you in Belagavi?</h2>
    <p class="muted small">We show food, NGOs, markets and wedding venues near the area you pick.</p>
    <button class="btn" id="gps" style="width:100%">Use my current location</button>
    <div class="f" style="margin:14px 0 6px"><label for="q">Search your area</label><input id="q" placeholder="e.g. Tilakwadi" autocomplete="off"></div>
    <div class="badges" id="areaList"></div>
    <p class="hint">Area centres are approximate (about 1 km).</p>
    <p style="text-align:right;margin:14px 0 0"><button class="btn ghost sm" id="cancelLoc">Cancel</button></p>`);
  $('#cancelLoc', b).onclick = closeDlg;
  const draw = () => {
    const q = $('#q', b).value.trim().toLowerCase(), list = S.areas.filter(a => [a.name, ...(a.aliases || [])].some(n => n.toLowerCase().includes(q)));
    $('#areaList', b).innerHTML = list.length ? list.map(a => `<button class="btn ghost sm" data-a="${esc(a.name)}">${esc(a.name)}</button>`).join('')
      : `<p class="muted small">${S.areas.length ? 'No Belagavi area matches that.' : 'Could not load the area list. Check your connection and reopen this.'}</p>`;
    $$('[data-a]', b).forEach(btn => btn.onclick = () => { const a = areaByName(btn.dataset.a); setLoc(a.lat, a.lng, a.name, then); });
  };
  $('#q', b).oninput = draw; draw();
  $('#gps', b).onclick = () => {
    if (!navigator.geolocation) return toast('Your browser does not support location', true);
    $('#gps', b).textContent = 'Locating…';
    navigator.geolocation.getCurrentPosition(pos => {
      const { latitude: la, longitude: lo } = pos.coords, n = nearestArea(la, lo);
      if (!n || n.km > 15) { $('#gps', b).textContent = 'Use my current location'; return toast('You seem to be outside Belagavi. Pick an area from the list.', true); }
      setLoc(la, lo, n.area.name, then);
    }, () => { $('#gps', b).textContent = 'Use my current location'; toast('Could not get your location. Pick your area from the list.', true); },
    { enableHighAccuracy: true, timeout: 10000 });
  };
}
function ensureLoc(then) { S.loc ? then() : openLoc(then); }

/* ------------------------------------------------------------ sign up / profile */
function openSignup() {
  (() => {
    let kind = 'NGO';
    const b = openDlg(`<h2>Join BhojanChain</h2>
      <form id="su"><p class="small" style="margin-top:0"><b>Who are you?</b></p>
      <div class="seg" id="kinds">${Object.entries(KIND).map(([k, v]) => `<button type="button" data-k="${k}" class="${k === kind ? 'on' : ''}"><span style="font-size:1.4rem">${v.icon}</span><br><b>${v.label}</b><br><span class="hint">${v.donor ? 'I have surplus food to give' : 'I need food'}</span></button>`).join('')}</div>
      <div class="f" style="margin-top:14px"><label for="n">Name</label><input id="n" required minlength="2" maxlength="80" placeholder="Shop, venue, NGO or your name"></div>
      <div class="f"><label for="p">Mobile number</label><input id="p" required type="tel" minlength="10" maxlength="20" pattern="(?:\\+?91(?: |-)?|0)?[6-9][0-9]{4}(?: |-)?[0-9]{5}" title="Enter a valid 10-digit Indian mobile number." autocomplete="tel" placeholder="+91 98xxxxxxxx"></div>
      <div class="f"><label for="pw">Create a password (6+ characters)</label><input id="pw" required type="password" minlength="6" maxlength="72" autocomplete="new-password"></div>
      <div class="f"><label for="ar">Area of Belagavi</label><select id="ar" required><option value="">Choose your area…</option>${S.areas.map(a => `<option ${S.loc && S.loc.label === a.name ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></div>
      <div class="f"><label for="a" id="aLbl">Address (optional)</label><input id="a" maxlength="120" placeholder="Shop / house no., street, nearest landmark"></div>
      <div class="cols"><div class="f"><label for="pin">PIN code (optional)</label><input id="pin" inputmode="numeric" maxlength="6" pattern="[1-9][0-9]{5}" title="Please enter a valid 6-digit PIN code." placeholder="590006"><span class="hint" id="pinHelp">A supplied PIN is checked through a public lookup service and must belong to Belagavi district.</span></div>
        <div class="f"><label for="pp">Exact map coordinates (optional)</label><input id="pp" inputmode="decimal" placeholder="Select on map or enter 15.8497, 74.4977"></div></div>
      <div class="f"><button class="btn ghost sm" type="button" id="searchAddress">Find address on map</button></div>
      <div class="map-frame" id="signupMap" role="application" aria-label="Select your pickup or drop-off location"></div>
      <p class="hint">Map tiles and address searches use public OpenStreetMap services. Your address is sent for lookup only when you choose “Find address on map”.</p>
      <p class="hint map-status" id="signupMapStatus" role="status">Tap the map to set an exact location; otherwise the selected area's approximate centre is used.</p>
      <p class="hint">A map pin is checked against the selected Belagavi area. The area centre is approximate if you do not set a pin.</p>
      <p class="hint" id="privacy"></p>
      <div class="row"><button type="button" class="btn ghost" id="cx">Cancel</button><button class="btn">Create profile</button></div>
      <p class="small" style="text-align:center;margin:12px 0 0">Already have an account? <a href="#" id="toLogin">Log in</a></p></form>`);
    $('#toLogin', b).onclick = e => { e.preventDefault(); openLogin(); };
    const refresh = () => {
      $$('#kinds button', b).forEach(x => x.classList.toggle('on', x.dataset.k === kind));
      $('#aLbl', b).textContent = KIND[kind].donor ? 'Pickup address (shown to receivers)' : 'Address (optional)';
      $('#a', b).required = KIND[kind].donor;
      $('#privacy', b).textContent = kind === 'INDIVIDUAL' ? 'Your phone number is only shared with a donor after you reserve food from them.' : '';
    };
    $$('#kinds button', b).forEach(x => x.onclick = () => { kind = x.dataset.k; refresh(); });
    refresh();
    $('#cx', b).onclick = closeDlg;
    let signupMap = null, selectedMarker = null;
    const areaPoint = () => areaByName($('#ar', b).value);
    const setSelectedPoint = (lat, lng) => {
      if (!signupMap) return;
      if (selectedMarker) selectedMarker.remove();
      selectedMarker = L.marker([lat, lng], { icon: pinIcon('pickup') }).addTo(signupMap)
        .bindPopup('Selected location');
      $('#pp', b).value = `${(+lat).toFixed(6)}, ${(+lng).toFixed(6)}`;
      signupMap.setView([lat, lng], 16);
      $('#signupMapStatus', b).textContent = 'Selected map coordinates. Confirm the marker is at your pickup or drop-off point.';
    };
    try {
      const start = areaPoint() || S.areas[0];
      signupMap = initializeLeaflet($('#signupMap', b), [start.lat, start.lng], 15, $('#signupMapStatus', b));
      signupMap.on('click', event => setSelectedPoint(event.latlng.lat, event.latlng.lng));
      requestAnimationFrame(() => signupMap.invalidateSize());
    } catch (error) {
      $('#signupMapStatus', b).textContent = `${error.message} You can still enter coordinates above.`;
    }
    $('#ar', b).onchange = () => {
      const area = areaPoint();
      if (!area || !signupMap) return;
      if (selectedMarker) selectedMarker.remove();
      selectedMarker = null;
      $('#pp', b).value = '';
      signupMap.setView([area.lat, area.lng], 15);
      $('#signupMapStatus', b).textContent = 'Area centre shown approximately. Tap the map to save your exact location.';
    };
    $('#pp', b).onchange = () => {
      const match = $('#pp', b).value.match(/^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/);
      if (match) setSelectedPoint(+match[1], +match[2]);
    };
    $('#pin', b).oninput = () => {
      const valid = !$('#pin', b).value || /^[1-9]\d{5}$/.test($('#pin', b).value);
      $('#pin', b).setCustomValidity(valid ? '' : 'Please enter a valid 6-digit PIN code.');
    };
    $('#p', b).oninput = () => {
      const valid = /^(?:(?:\+?91|0)[ -]?)?[6-9](?:[ -]?\d){9}$/.test($('#p', b).value.trim());
      $('#p', b).setCustomValidity(valid ? '' : 'Enter a valid 10-digit Indian mobile number.');
    };
    $('#searchAddress', b).onclick = async () => {
      const area = areaPoint();
      if (!area) return toast('Choose your Belagavi area first.', true);
      if (!signupMap) return toast('Map is unavailable. Enter coordinates manually or try again later.', true);
      const query = [$('#a', b).value.trim(), area.name, 'Belagavi', 'Karnataka', $('#pin', b).value.trim()].filter(Boolean).join(', ');
      $('#searchAddress', b).disabled = true;
      $('#signupMapStatus', b).textContent = 'Searching OpenStreetMap…';
      try {
        const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=in&q=${encodeURIComponent(query)}`;
        const response = await fetch(url);
        if (!response.ok) throw new Error('Location search is unavailable.');
        const results = await response.json();
        if (!results.length) throw new Error('No matching address found. Tap the map or enter coordinates.');
        const lat = +results[0].lat, lng = +results[0].lon;
        if (hav(area.lat, area.lng, lat, lng) > 6) throw new Error('Search result is outside the selected Belagavi area.');
        setSelectedPoint(lat, lng);
      } catch (error) {
        $('#signupMapStatus', b).textContent = error.message;
      } finally {
        $('#searchAddress', b).disabled = false;
      }
    };
    $('#su', b).onsubmit = async e => {
      e.preventDefault();
      try {
        const area = $('#ar', b).value, raw = $('#pp', b).value.trim();
        const body = { name: $('#n', b).value, kind, phone: $('#p', b).value, password: $('#pw', b).value, area, address: $('#a', b).value, pincode: $('#pin', b).value.trim() || null };
        if (raw) {
          const m = raw.match(/^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/);
          if (!m) return toast('Map pin must look like 15.8497, 74.4977', true);
          body.lat = +m[1]; body.lng = +m[2];
        }
        const o = await api('/orgs', { method: 'POST', body: JSON.stringify(body) });
        startSession(o, area);
        updateHeader(); closeDlg(); toast(`Welcome, ${o.name}!`); S.tab = KIND[kind].donor ? 'share' : 'find'; syncTabs(); render();
      } catch (err) { toast(err.message, true); }
    };
  })();
}
function startSession(o, area) {
  S.me = { id: o.id, token: o.token, name: o.name, kind: o.kind, phone: o.phone, lat: o.lat, lng: o.lng, area: o.area || area || '', pincode: o.pincode || '', address: o.address, must_change_password: Boolean(o.must_change_password) }; store.set('bc_me', S.me);
  if (!S.loc) { S.loc = { lat: o.lat, lng: o.lng, label: area || (nearestArea(o.lat, o.lng) || { area: { name: 'Belagavi' } }).area.name }; store.set('bc_loc', S.loc); }
}
function openLogin() {
  const b = openDlg(`<h2>Log in</h2>
    <form id="li"><div class="f"><label for="lp">Mobile number</label><input id="lp" required type="tel" pattern="(?:\\+?91(?: |-)?|0)?[6-9][0-9]{4}(?: |-)?[0-9]{5}" title="Enter a valid 10-digit Indian mobile number." autocomplete="tel" placeholder="+91 98xxxxxxxx"></div>
      <div class="f"><label for="lw">Password</label><input id="lw" required type="password" autocomplete="current-password"></div>
      <div class="row"><button type="button" class="btn ghost" id="cx">Cancel</button><button class="btn" id="lgo">Log in</button></div>
      <p class="small" style="text-align:center;margin:12px 0 0">New here? <a href="#" id="toSignup">Create an account</a></p>
      <p class="hint" style="text-align:center"><a href="#" id="forgotPassword">Forgot your password?</a></p>
      <p class="small" style="text-align:center"><a href="#" id="toAdmin">Admin login</a></p></form>`);
  $('#cx', b).onclick = closeDlg;
  $('#toSignup', b).onclick = e => { e.preventDefault(); openSignup(); };
  $('#toAdmin', b).onclick = e => { e.preventDefault(); openAdminLogin(); };
  $('#forgotPassword', b).onclick = e => { e.preventDefault(); openPasswordHelp(); };
  $('#li', b).onsubmit = async e => {
    e.preventDefault(); $('#lgo', b).disabled = true;
    try {
      const body = { phone: $('#lp', b).value.trim(), password: $('#lw', b).value };
      const o = await api('/login', { method: 'POST', body: JSON.stringify(body) });
      startSession(o); updateHeader(); closeDlg();
      S.tab = KIND[o.kind].donor ? 'activity' : 'find'; syncTabs(); render();
      if (o.must_change_password) {
        toast('Choose a new password before continuing.', true);
        openChangePassword();
      } else toast(`Welcome back, ${o.name}!`);
    } catch (err) { toast(err.message, true); $('#lgo', b).disabled = false; }
  };
}
function openPasswordHelp() {
  const b = openDlg(`<h2>Reset your password</h2>
    <p>Contact the BhojanChain administrator and provide your registered mobile number. After confirming your identity, the administrator can issue a one-time temporary password from <b>Admin → Accounts</b>.</p>
    <p class="hint">After signing in with the temporary password, you must choose a new password before using the account.</p>
    <p style="text-align:right;margin-bottom:0"><button class="btn ghost" id="cx">Close</button></p>`);
  $('#cx', b).onclick = closeDlg;
}
function openChangePassword() {
  const b = openDlg(`<h2>Change password</h2>
    <form id="changePassword">
      <div class="f"><label for="currentPassword">Current password</label><input id="currentPassword" type="password" required autocomplete="current-password"></div>
      <div class="f"><label for="newPassword">New password (8+ characters)</label><input id="newPassword" type="password" minlength="8" maxlength="72" required autocomplete="new-password"></div>
      <div class="f"><label for="confirmPassword">Confirm new password</label><input id="confirmPassword" type="password" minlength="8" maxlength="72" required autocomplete="new-password"></div>
      <div class="row"><button type="button" class="btn ghost" id="cx">Cancel</button><button class="btn">Update password</button></div>
    </form>`);
  $('#cx', b).onclick = closeDlg;
  $('#changePassword', b).onsubmit = async event => {
    event.preventDefault();
    const newPassword = $('#newPassword', b).value;
    if (newPassword !== $('#confirmPassword', b).value) return toast('The new passwords do not match.', true);
    try {
      const result = await api(`/orgs/${encodeURIComponent(S.me.id)}/password`, {
        method: 'POST',
        body: JSON.stringify({ current_password: $('#currentPassword', b).value, new_password: newPassword }),
      });
      S.me.token = result.token;
      S.me.must_change_password = false;
      store.set('bc_me', S.me);
      closeDlg();
      toast('Password updated. Other sessions have been signed out.');
    } catch (error) {
      toast(error.message, true);
    }
  };
}
function openEditProfile() {
  if (!S.me) return openLogin();
  const parts = (S.me.address || '').split(',').map(part => part.trim()).filter(Boolean);
  if (parts.length && /^Belagavi(?:\s+[1-9]\d{5})?$/i.test(parts.at(-1))) parts.pop();
  if (parts.length && parts.at(-1).toLowerCase() === (S.me.area || '').toLowerCase()) parts.pop();
  const street = parts.join(', ');
  const startArea = areaByName(S.me.area) || nearestArea(S.me.lat, S.me.lng)?.area || S.areas[0];
  const b = openDlg(`<h2>Edit profile location</h2>
    <form id="editProfile">
      <div class="f"><label for="profileArea">Area of Belagavi</label><select id="profileArea" required>${S.areas.map(area => `<option value="${esc(area.name)}" ${area.name === startArea?.name ? 'selected' : ''}>${esc(area.name)}</option>`).join('')}</select></div>
      <div class="f"><label for="profileAddress">Street, house/shop or landmark</label><input id="profileAddress" maxlength="200" value="${esc(street)}" placeholder="Street or nearest landmark"></div>
      <div class="f"><label for="profilePin">PIN code (optional)</label><input id="profilePin" inputmode="numeric" maxlength="6" pattern="[1-9][0-9]{5}" value="${esc(S.me.pincode || '')}" title="Please enter a valid 6-digit PIN code."><span class="hint">A supplied PIN is checked against India Post and must belong to Belagavi district.</span></div>
      <div class="f"><label for="profileCoordinates">Selected coordinates</label><input id="profileCoordinates" inputmode="decimal" required></div>
      <div class="f"><button class="btn ghost sm" type="button" id="profileSearch">Find address on map</button></div>
      <div class="map-frame" id="profileMap" role="application" aria-label="Select your updated profile location"></div>
      <p class="hint map-status" id="profileMapStatus" role="status">Tap the map to select your updated location.</p>
      <div class="row"><button type="button" class="btn ghost" id="profileCancel">Cancel</button><button class="btn" id="profileSave">Save location</button></div>
    </form>`);
  const form = $('#editProfile', b);
  const coordinates = $('#profileCoordinates', b);
  let map = null, marker = null;
  const setMarker = (lat, lng) => {
    coordinates.value = `${(+lat).toFixed(6)}, ${(+lng).toFixed(6)}`;
    if (!map) return;
    if (marker) marker.remove();
    marker = L.marker([lat, lng], { icon: pinIcon('pickup') }).addTo(map).bindPopup('Updated profile location');
    map.setView([lat, lng], 16);
  };
  try {
    map = initializeLeaflet($('#profileMap', b), [S.me.lat, S.me.lng], 15, $('#profileMapStatus', b));
    map.on('click', event => setMarker(event.latlng.lat, event.latlng.lng));
    setMarker(S.me.lat, S.me.lng);
    requestAnimationFrame(() => map.invalidateSize());
  } catch (error) {
    $('#profileMapStatus', b).textContent = `${error.message} Enter coordinates manually.`;
    coordinates.value = `${S.me.lat}, ${S.me.lng}`;
  }
  $('#profileArea', b).onchange = () => {
    const area = areaByName($('#profileArea', b).value);
    if (area && map) {
      setMarker(area.lat, area.lng);
      $('#profileMapStatus', b).textContent = 'Area centre selected. Tap the map to choose an exact pickup/drop-off point.';
    }
  };
  coordinates.onchange = () => {
    const match = coordinates.value.match(/^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (match) setMarker(+match[1], +match[2]);
  };
  $('#profilePin', b).oninput = () => {
    const value = $('#profilePin', b).value;
    $('#profilePin', b).setCustomValidity(!value || /^[1-9]\d{5}$/.test(value) ? '' : 'Please enter a valid 6-digit PIN code.');
  };
  $('#profileCancel', b).onclick = closeDlg;
  $('#profileSearch', b).onclick = async () => {
    const area = areaByName($('#profileArea', b).value);
    if (!area || !map) return toast('Map lookup is unavailable. Select a location manually.', true);
    const query = [$('#profileAddress', b).value.trim(), area.name, 'Belagavi', 'Karnataka', $('#profilePin', b).value.trim()].filter(Boolean).join(', ');
    $('#profileSearch', b).disabled = true;
    $('#profileMapStatus', b).textContent = 'Searching OpenStreetMap…';
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=in&q=${encodeURIComponent(query)}`);
      if (!response.ok) throw new Error('Location search is unavailable.');
      const results = await response.json();
      if (!results.length) throw new Error('No matching address found. Tap the map or enter coordinates.');
      const lat = +results[0].lat, lng = +results[0].lon;
      if (hav(area.lat, area.lng, lat, lng) > 6) throw new Error('Search result is outside the selected Belagavi area.');
      setMarker(lat, lng);
    } catch (error) {
      $('#profileMapStatus', b).textContent = error.message;
    } finally {
      $('#profileSearch', b).disabled = false;
    }
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const match = coordinates.value.match(/^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (!match) return toast('Enter coordinates as latitude, longitude.', true);
    const save = $('#profileSave', b);
    save.disabled = true;
    try {
      const result = await api(`/orgs/${encodeURIComponent(S.me.id)}/profile`, {
        method: 'PUT',
        body: JSON.stringify({
          area: $('#profileArea', b).value,
          address: $('#profileAddress', b).value.trim(),
          pincode: $('#profilePin', b).value.trim() || null,
          lat: +match[1],
          lng: +match[2],
        }),
      });
      S.me = { ...S.me, ...result };
      S.loc = { lat: result.lat, lng: result.lng, label: result.area };
      store.set('bc_me', S.me);
      store.set('bc_loc', S.loc);
      updateHeader();
      closeDlg();
      toast('Profile address and location updated.');
      render();
    } catch (error) {
      toast(error.message, true);
      save.disabled = false;
    }
  };
}
function openProfile() {
  if (!S.me) return openSignup();
  const b = openDlg(`<h2>${KIND[S.me.kind].icon} ${esc(S.me.name)}</h2>
    <p class="muted">${KIND[S.me.kind].label} · ${esc(S.me.phone)}${S.me.address ? '<br>📍 ' + esc(S.me.address) : ''}</p>
    <p class="hint">Your account is saved on the server. Log out here and log in again any time, on any phone, with your mobile number and password.</p>
    <p class="row wrap"><button class="btn ghost sm" id="editProfile">Edit address &amp; location</button><button class="btn ghost sm" id="changePassword">Change password</button></p>
    ${S.admin ? '<p><button class="btn ghost sm" id="adminPanel">Open admin accounts</button></p>' : ''}
    <div class="row"><button class="btn ghost" id="cx">Close</button><button class="btn danger" id="out">Log out</button></div>`);
  $('#cx', b).onclick = closeDlg;
  $('#editProfile', b).onclick = openEditProfile;
  $('#changePassword', b).onclick = openChangePassword;
  if ($('#adminPanel', b)) $('#adminPanel', b).onclick = openAdminPanel;
  $('#out', b).onclick = () => {
    S.me = null; store.del('bc_me');
    S.loc = null; store.del('bc_loc');
    updateHeader(); closeDlg(); render(); toast('Logged out; choose your location');
    openLoc();
  };
}

function openAdminLogin() {
  const b = openDlg(`<h2>Admin login</h2>
    <form id="al">
      <div class="f"><label for="au">Admin username</label><input id="au" required autocomplete="username"></div>
      <div class="f"><label for="aw">Password</label><input id="aw" required type="password" autocomplete="current-password"></div>
      <div class="row"><button type="button" class="btn ghost" id="cx">Cancel</button><button class="btn">Log in as admin</button></div>
    </form>`);
  $('#cx', b).onclick = closeDlg;
  $('#al', b).onsubmit = async e => {
    e.preventDefault();
    try {
      const r = await api('/admin/login', { method: 'POST', body: JSON.stringify({ username: $('#au', b).value, password: $('#aw', b).value }) });
      S.admin = r.token; store.set('bc_admin', S.admin);
      closeDlg(); await openAdminPanel();
    } catch (err) { toast(err.message, true); }
  };
}

async function openAdminPanel(period = 'daily') {
  if (!S.admin) return openAdminLogin();
  try {
    const [accounts, reports, analytics, catalog] = await Promise.all([
      api('/admin/accounts'),
      api('/admin/reports'),
      api(`/admin/analytics?period=${encodeURIComponent(period)}`),
      api('/catalog'),
    ]);
    const totalQuantity = analytics.summary.quantity_rescued_by_unit
      .map(item => `${num(item.quantity)} ${esc(item.unit)}`).join(' · ') || '0';
    const foodLabels = new Map(catalog.items.map(item => [item.key, item.label]));
    const distribution = analytics.food_distribution.map(item => ({
      ...item,
      chart_label: foodLabels.get(item.item_key) || item.item_key,
    }));
    const b = openDlg(`<h2>Admin · Accounts &amp; analytics</h2>
      <p class="muted small">${accounts.length} registered account${accounts.length === 1 ? '' : 's'}</p>
      <div class="row wrap analytics-controls">
        <label for="analyticsPeriod"><b>Report range</b></label>
        <select id="analyticsPeriod" aria-label="Analytics period">
          <option value="daily" ${period === 'daily' ? 'selected' : ''}>Daily · 30 days</option>
          <option value="weekly" ${period === 'weekly' ? 'selected' : ''}>Weekly · 12 weeks</option>
          <option value="monthly" ${period === 'monthly' ? 'selected' : ''}>Monthly · 12 months</option>
          <option value="yearly" ${period === 'yearly' ? 'selected' : ''}>Yearly · 5 years</option>
        </select>
        <button class="btn ghost sm" id="analyticsCsv">Export analytics CSV</button>
      </div>
      <p class="hint">Period: ${esc(analytics.range_start)} to ${esc(analytics.range_end_exclusive)} (end date excluded, ${esc(analytics.timezone)}).</p>
      <div class="analytics-metrics">
        <div class="card"><b>${analytics.summary.total_donors}</b><span>Total donors</span></div>
        <div class="card"><b>${analytics.summary.total_ngos}</b><span>Total NGOs</span></div>
        <div class="card"><b>${analytics.summary.total_listings}</b><span>Total listings</span></div>
        <div class="card"><b>${analytics.summary.completed_reservations}</b><span>Completed reservations</span></div>
        <div class="card"><b>${totalQuantity}</b><span>Quantity rescued, by unit</span></div>
      </div>
      <div class="analytics-charts">
        <section class="card">${analyticsBarChart(analytics.buckets, 'completed_reservations', row => row.period, 'Completed reservations trend')}</section>
        <section class="card">${analyticsBarChart(distribution, 'completed_reservations', row => `${row.chart_label} (${row.unit})`, 'Food distribution by completed reservations')}</section>
      </div>
      <h3>Rescued food by type and unit</h3>
      ${analytics.food_distribution.length ? `<div class="tablewrap"><table><thead><tr><th>Food</th><th>Unit</th><th>Completed reservations</th><th>Quantity rescued</th></tr></thead><tbody>
        ${analytics.food_distribution.map(item => `<tr><td>${esc(foodLabels.get(item.item_key) || item.item_key)}</td><td>${esc(item.unit)}</td><td>${item.completed_reservations}</td><td>${num(item.quantity_rescued)}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted small">No completed reservations recorded yet.</p>'}
      <h3>Daily report snapshots</h3>
      <p class="hint">Period: daily · report dates use India time.</p>
      <div class="admin-reports">
        ${reports.map(r => `<div class="card"><b>${esc(r.report_date)} (IST)</b>
          <div class="hint">New accounts: ${r.new_accounts} · New listings: ${r.new_listings}<br>
            Reservations: ${r.reservations} · Picked up: ${r.picked_up} · Cancelled: ${r.cancelled}</div>
          <button class="btn ghost sm" data-report-download="${esc(r.report_date)}">Download daily CSV</button></div>`).join('') || '<p class="muted">No daily snapshots yet.</p>'}
      </div>
      <h3>Account management</h3>
      <div class="admin-accounts">
        ${accounts.map(a => `<div class="card" style="margin:8px 0"><b>${esc(a.name)}</b> · ${esc(KIND[a.kind]?.label || a.kind)}
          <div class="hint">${esc(a.phone)} · ${esc(a.address || '')}<br>${a.listing_count} listings · ${a.claim_count} claims · ID ${esc(a.id)}</div>
            <button class="btn ghost sm" data-reset-password="${esc(a.id)}" data-name="${esc(a.name)}">Reset password</button>
          <button class="btn danger sm" data-delete="${esc(a.id)}" data-name="${esc(a.name)}">Delete account</button></div>`).join('') || '<p class="muted">No accounts.</p>'}
      </div>
      <p style="text-align:right"><button class="btn ghost sm" id="cx">Close</button></p>`);
    $('#cx', b).onclick = closeDlg;
    $('#analyticsPeriod', b).onchange = () => openAdminPanel($('#analyticsPeriod', b).value);
    $('#analyticsCsv', b).onclick = () => downloadAnalyticsCsv(analytics);
    $$('[data-report-download]', b).forEach(btn => btn.onclick = () => {
      const report = reports.find(r => r.report_date === btn.dataset.reportDownload);
      if (report) downloadDailyReportCsv(report);
    });
    $$('[data-delete]', b).forEach(btn => btn.onclick = async () => {
      if (!confirm(`Delete ${btn.dataset.name} and their listings and claims?`)) return;
      try {
        await api('/admin/accounts/' + encodeURIComponent(btn.dataset.delete), { method: 'DELETE' });
        toast('Account deleted'); await openAdminPanel(period);
      } catch (err) { toast(err.message, true); }
    });
    $$('[data-reset-password]', b).forEach(btn => btn.onclick = async () => {
      if (!confirm(`Confirm ${btn.dataset.name}'s identity before issuing a temporary password. Continue?`)) return;
      try {
        const result = await api(`/admin/accounts/${encodeURIComponent(btn.dataset.resetPassword)}/password-reset`, { method: 'POST' });
        const reset = openDlg(`<h2>Temporary password issued</h2>
          <p>Share this once with the verified account owner using a secure channel. It will not be shown again.</p>
          <p><code class="code">${esc(result.temporary_password)}</code></p>
          <p class="hint">The owner must sign in and change this password before using the account.</p>
          <p style="text-align:right;margin-bottom:0"><button class="btn" id="cx">Done</button></p>`);
        $('#cx', reset).onclick = () => openAdminPanel(period);
      } catch (err) { toast(err.message, true); }
    });
  } catch (err) {
    if (err.message.includes('Admin login')) { S.admin = null; store.del('bc_admin'); openAdminLogin(); }
    else toast(err.message, true);
  }
}

/* ------------------------------------------------------------ tabs */
function syncTabs() { $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === S.tab)); }
$('#tabs').addEventListener('click', e => { const b = e.target.closest('button[data-tab]'); if (!b) return; S.tab = b.dataset.tab; syncTabs(); render(); });
$('#locBtn').onclick = () => openLoc();
$('#meBtn').onclick = () => (S.me ? openProfile() : openLogin());

let renderSeq = 0;
async function render(silent = false) {
  const seq = ++renderSeq, v = $('#view');
  if (!silent) v.innerHTML = '<p class="empty">Loading…</p>';
  try {
    const html = await ({ find: viewFind, share: viewShare, activity: viewActivity, network: viewNetwork, ride: viewRide, guide: viewGuide }[S.tab])(v);
    if (seq !== renderSeq) return; // a newer render started
    if (silent && v.contains(document.activeElement) && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) { afterHook = null; return; } // never disturb typing
    if (typeof html === 'string') v.innerHTML = html;
    v.querySelectorAll('[data-after]').forEach(() => {});
    afterRender();
  } catch (err) { if (seq === renderSeq && !silent) v.innerHTML = `<p class="empty">⚠️ ${esc(err.message)}</p>`; }
}
let afterHook = null;
function handleFoodImages(root = document) {
  $$('img[data-food-image]', root).forEach(image => { image.onerror = () => image.remove(); });
}
function afterRender() {
  if (afterHook) { const h = afterHook; afterHook = null; h(); }
  handleFoodImages();
  tick();
}

function foodImageHTML(imageId, title) {
  return imageId
    ? `<img class="food-image" data-food-image src="${API}/media/${encodeURIComponent(imageId)}" alt="${esc(title)}" loading="lazy">`
    : '';
}
function validateFoodImage(file) {
  const extensions = new Set(['.jpg', '.jpeg', '.png', '.webp']);
  const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
  const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
  if (!extensions.has(extension) || (file.type && !allowedTypes.has(file.type))) {
    throw new Error('Choose a JPG, JPEG, PNG or WebP image.');
  }
  if (file.size > 5 * 1024 * 1024) throw new Error('Food images must be 5 MB or smaller.');
}
async function uploadFoodImage(file) {
  validateFoodImage(file);
  let response;
  try {
    response = await fetch(`${API}/orgs/${encodeURIComponent(S.me.id)}/food-images`, {
      method: 'POST',
      headers: {
        'X-Org-Token': S.me.token,
        'Content-Type': file.type || 'application/octet-stream',
      },
      body: file,
    });
  } catch {
    throw new Error('Could not upload the image. Check your connection and try again.');
  }
  if (!response.ok) {
    let message = `Image upload failed (${response.status}).`;
    try { message = (await response.json()).detail || message; } catch { /* retain explicit status */ }
    throw new Error(message);
  }
  return (await response.json()).image_id;
}

/* ------------------------------------------------------------ FIND FOOD */
function priceHTML(l) {
  if (l.is_free) return `<span class="price free">FREE</span>`;
  return `<span class="price">₹${num(l.price_per_unit)}/${esc(l.unit)}${l.market_price_per_unit ? `<s>₹${num(l.market_price_per_unit)}</s>` : ''}</span>${l.discount_pct ? ` <span class="badge">${l.discount_pct}% off</span>` : ''}`;
}
function listingCard(l, { mine = false, routeSelection = false } = {}) {
  const k = KIND[l.donor_kind];
  let dist = l.distance_km != null ? `📍 ${l.distance_km.toFixed(1)} km` : '';
  if (l.distance_km != null) { const bk = rideFares(Math.max(0.5, l.distance_km * ROAD_FACTOR))[0]; dist += ` · 🏍️ ride ~₹${bk.lo}–${bk.hi}`; }
  return `<article class="card" data-id="${esc(l.id)}">
    ${foodImageHTML(l.image_id, l.title)}
    <div class="row" style="align-items:flex-start"><div class="row" style="justify-content:flex-start;align-items:flex-start;gap:10px"><span class="emoji">${l.emoji}</span>
      <div><h3 class="ttl">${esc(l.title)}</h3><div class="muted small">${k.icon} ${esc(l.donor_name)}${dist ? ' · ' + dist : ''}</div></div></div>${priceHTML(l)}</div>
    <div class="badges"><span class="badge ${l.group === 'COOKED' ? 'cooked' : ''}">${l.group === 'COOKED' ? '🍲 Cooked' : '🥬 Raw'}</span>
      <span class="badge ${l.is_veg ? 'veg' : 'nonveg'}">${l.is_veg ? '● Veg' : '● Non-veg'}</span>
      <span class="badge">${num(l.quantity_left)} ${esc(l.unit)} left</span></div>
    ${l.description ? `<div class="small">${esc(l.description)}</div>` : ''}
    ${freshHTML(l)}
    <div class="row wrap"><span class="hint">${esc(l.address || '')}</span>
      <button class="btn ghost sm" data-pickup-map="${esc(l.id)}">Pickup map</button>
      ${routeSelection ? `<label class="pill route-select"><input type="checkbox" data-route-select="${esc(l.id)}" ${S.routeSelection.includes(l.id) ? 'checked' : ''} ${!S.routeSelection.includes(l.id) && S.routeSelection.length >= 8 ? 'disabled' : ''}> Add pickup</label>` : ''}
      ${mine ? '' : `<button class="btn" data-reserve="${esc(l.id)}" ${minsLeft(l.expires_at) <= 0 ? 'disabled' : ''}>${l.is_free ? 'Reserve free' : 'Reserve'}</button>`}</div>
  </article>`;
}
function openPickupMap(listing) {
  const b = openDlg(`<h2>Pickup location</h2>
    <p class="muted small">${esc(listing.donor_name)} · ${esc(listing.address || '')}</p>
    <div class="map-frame" id="pickupMap" role="application" aria-label="Donor pickup location map"></div>
    <p class="hint">Map tiles are loaded from OpenStreetMap.</p>
    <p class="hint map-status" id="pickupMapStatus" role="status"></p>
    <p style="text-align:right;margin-bottom:0"><button class="btn ghost" id="closeMap">Close</button></p>`);
  $('#closeMap', b).onclick = closeDlg;
  initializeRouteMap($('#pickupMap', b), $('#pickupMapStatus', b), {
    name: listing.donor_name, address: listing.address, lat: listing.lat, lng: listing.lng,
  });
}
function openOptimizedRoute(result) {
  const b = openDlg(`<h2>Optimized food pickup route</h2>
    <p class="muted small">Start and final drop-off: ${esc(result.destination.name)} · ${esc(result.destination.address || '')}</p>
    <div class="map-frame" id="routePlanMap" role="application" aria-label="Optimized multi-stop pickup route"></div>
    <p class="hint map-status" id="routePlanStatus" role="status"></p>
    <h3>Visiting order</h3>
    <ol class="route-stops">${result.stops.map(stop => `<li>${foodImageHTML(stop.image_id, stop.title)}<b>${esc(stop.title)}</b> · ${esc(stop.donor_name)}<br><span class="hint">${esc(stop.address || '')}</span></li>`).join('')}
      <li><b>Final drop-off:</b> ${esc(result.destination.name)} · ${esc(result.destination.address || '')}</li></ol>
    <p class="row" style="justify-content:flex-end"><button class="btn ghost" id="closeRoutePlan">Close</button></p>`);
  $('#closeRoutePlan', b).onclick = closeDlg;
  handleFoodImages(b);
  const status = $('#routePlanStatus', b);
  const points = [result.destination, ...result.stops];
  try {
    const center = [points.reduce((sum, point) => sum + +point.lat, 0) / points.length,
      points.reduce((sum, point) => sum + +point.lng, 0) / points.length];
    const map = initializeLeaflet($('#routePlanMap', b), center, 13, status);
    result.stops.forEach((stop, index) => addMapMarker(map, {
      ...stop,
      name: `Pickup ${index + 1}: ${stop.title} · ${stop.donor_name}`,
    }, 'pickup'));
    addMapMarker(map, {
      ...result.destination,
      name: `Final drop-off: ${result.destination.name}`,
    }, 'drop');
    const bounds = points.map(point => [+point.lat, +point.lng]);
    if (result.geometry_available && result.geometry) {
      const line = L.geoJSON(result.geometry, { style: { color: '#159447', weight: 5, opacity: 0.85 } }).addTo(map);
      map.fitBounds(line.getBounds(), { padding: [28, 28], maxZoom: 14 });
    } else {
      map.fitBounds(bounds, { padding: [28, 28], maxZoom: 14 });
    }
    const distance = `${(result.distance_meters / 1000).toFixed(1)} km road distance`;
    const duration = Number.isFinite(result.duration_seconds)
      ? ` · about ${Math.round(result.duration_seconds / 60)} min`
      : '';
    status.textContent = result.geometry_available
      ? `Optimized route: ${distance}${duration}.`
      : `${distance}. ${result.geometry_message || 'Route geometry is unavailable; no route line is shown.'}`;
  } catch (error) {
    status.textContent = `The optimized stops are listed, but the map could not be displayed: ${error.message}`;
  }
}
async function requestOptimizedRoute() {
  if (!S.me || S.me.kind !== 'NGO') return toast('Sign in with an NGO profile to plan pickups.', true);
  if (!S.routeSelection.length) return toast('Select at least one food pickup.', true);
  try {
    const result = await api(`/orgs/${encodeURIComponent(S.me.id)}/route-plan`, {
      method: 'POST',
      body: JSON.stringify({ listing_ids: S.routeSelection }),
    });
    openOptimizedRoute(result);
  } catch (error) {
    toast(error.message, true);
  }
}
async function openEditListing(listing) {
  if (!S.catalog) S.catalog = await api('/catalog');
  const items = S.catalog.items;
  const itemOptions = group => items.filter(item => item.group === group)
    .map(item => `<option value="${esc(item.key)}" ${item.key === listing.item_key ? 'selected' : ''}>${item.emoji} ${esc(item.label)}</option>`).join('');
  const prepared = new Date(Date.parse(listing.prepared_at) - new Date(listing.prepared_at).getTimezoneOffset() * 60000)
    .toISOString().slice(0, 16);
  const item = items.find(value => value.key === listing.item_key);
  const maxHours = listing.storage === 'COLD' ? item.cold_h : item.room_h;
  const currentHours = listing.total_shelf_minutes / 60;
  const override = currentHours < maxHours - 0.02 ? currentHours.toFixed(2) : '';
  const b = openDlg(`<h2>Edit food listing</h2>
    <form id="editListing">
      ${foodImageHTML(listing.image_id, listing.title)}
      <div class="f"><label for="editImage">Replace food image (JPG, PNG or WebP; max 5 MB)</label><input id="editImage" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"></div>
      ${listing.image_id ? '<label class="pill"><input id="removeImage" type="checkbox" style="width:auto"> Remove current image</label>' : ''}
      <div class="f"><label for="editItem">Food type</label><select id="editItem" required><optgroup label="Cooked food">${itemOptions('COOKED')}</optgroup><optgroup label="Raw food">${itemOptions('RAW')}</optgroup></select></div>
      <div class="f"><label for="editTitle">Title</label><input id="editTitle" maxlength="80" value="${esc(listing.title)}" required></div>
      <div class="f"><label for="editDescription">Details</label><textarea id="editDescription" maxlength="300" rows="2">${esc(listing.description)}</textarea></div>
      <div class="cols"><div class="f"><label for="editQuantity">Total quantity (${esc(listing.unit)})</label><input id="editQuantity" type="number" min="0.1" max="100000" step="any" value="${listing.quantity}" required></div>
        <div class="f"><label for="editUnit">Unit</label><select id="editUnit">${S.catalog.units.map(unit => `<option ${unit === listing.unit ? 'selected' : ''}>${unit}</option>`).join('')}</select></div></div>
      <div class="f"><label><input id="editFree" type="checkbox" ${listing.is_free ? 'checked' : ''} style="width:auto"> Give it away for free</label></div>
      <div class="cols" id="editPaid" ${listing.is_free ? 'hidden' : ''}><div class="f"><label for="editPrice">Price per unit (₹)</label><input id="editPrice" type="number" min="0" max="100000" step="any" value="${listing.price_per_unit}"></div>
        <div class="f"><label for="editMarket">Market price (₹, optional)</label><input id="editMarket" type="number" min="0" max="100000" step="any" value="${listing.market_price_per_unit ?? ''}"></div></div>
      <div class="cols"><div class="f"><label for="editStorage">Storage</label><select id="editStorage"><option value="ROOM" ${listing.storage === 'ROOM' ? 'selected' : ''}>Room temperature / hot-held</option><option value="COLD" ${listing.storage === 'COLD' ? 'selected' : ''}>Refrigerated / cold</option></select></div>
        <div class="f"><label for="editPrepared">Cooked / bought at</label><input id="editPrepared" type="datetime-local" value="${prepared}" required></div></div>
      <div class="cols"><div class="f"><label for="editOverride">Safe-hours limit (optional; may only shorten)</label><input id="editOverride" type="number" min="0.25" step="0.25" value="${override}"></div>
        <div class="f"><label><input id="editVeg" type="checkbox" ${listing.is_veg ? 'checked' : ''} style="width:auto"> Vegetarian</label></div></div>
      <p class="hint">Already reserved or picked-up quantity cannot be removed.</p>
      <div class="row"><button type="button" class="btn ghost" id="editCancel">Cancel</button><button class="btn" id="editSave">Save changes</button></div>
    </form>`);
  const form = $('#editListing', b);
  handleFoodImages(b);
  $('#editCancel', b).onclick = closeDlg;
  $('#editFree', b).onchange = () => { $('#editPaid', b).hidden = $('#editFree', b).checked; };
  let stagedImageId = null;
  $('#editImage', b).onchange = () => {
    const file = $('#editImage', b).files[0];
    if (!file) return;
    try { validateFoodImage(file); }
    catch (error) { $('#editImage', b).value = ''; toast(error.message, true); }
  };
  form.onsubmit = async event => {
    event.preventDefault();
    const save = $('#editSave', b);
    save.disabled = true;
    try {
      const imageFile = $('#editImage', b).files[0];
      if (imageFile) stagedImageId = await uploadFoodImage(imageFile);
      const currentItem = items.find(value => value.key === $('#editItem', b).value);
      const body = {
        item_key: $('#editItem', b).value,
        title: $('#editTitle', b).value,
        description: $('#editDescription', b).value,
        quantity: +$('#editQuantity', b).value,
        unit: $('#editUnit', b).value,
        price_per_unit: $('#editFree', b).checked ? 0 : +$('#editPrice', b).value || 0,
        market_price_per_unit: $('#editFree', b).checked || !$('#editMarket', b).value ? null : +$('#editMarket', b).value,
        storage: $('#editStorage', b).value,
        prepared_at: new Date($('#editPrepared', b).value).toISOString(),
        safe_hours_override: $('#editOverride', b).value ? +$('#editOverride', b).value : null,
        is_veg: $('#editVeg', b).checked,
        image_id: $('#removeImage', b)?.checked ? null : (stagedImageId || listing.image_id || null),
      };
      if (!currentItem) throw new Error('Choose a valid food type.');
      await api(`/orgs/${encodeURIComponent(S.me.id)}/listings/${encodeURIComponent(listing.id)}`, {
        method: 'PUT',
        body: JSON.stringify(body),
      });
      closeDlg();
      toast('Listing updated.');
      render();
    } catch (error) {
      toast(error.message, true);
      save.disabled = false;
    }
  };
}
async function viewFind() {
  const f = S.f, p = new URLSearchParams();
  if (S.loc) { p.set('lat', S.loc.lat); p.set('lng', S.loc.lng); p.set('radius_km', f.radius); }
  if (f.group) p.set('group', f.group);
  if (f.veg) p.set('veg_only', '1');
  if (f.free) p.set('free_only', '1');
  p.set('sort', S.loc ? f.sort : 'soonest');
  const list = await api('/listings?' + p);
  const canPlanRoute = S.me?.kind === 'NGO';
  afterHook = () => {
    const v = $('#view');
    $$('[data-f]', v).forEach(el => el.onchange = () => {
      const k = el.dataset.f; f[k] = el.type === 'checkbox' ? el.checked : (k === 'radius' ? +el.value : el.value); render();
    });
    const sl = $('#setLoc', v); if (sl) sl.onclick = () => openLoc();
    $$('[data-reserve]', v).forEach(b => b.onclick = () => openReserve(list.find(x => x.id === b.dataset.reserve)));
    $$('[data-pickup-map]', v).forEach(b => b.onclick = () => openPickupMap(list.find(x => x.id === b.dataset.pickupMap)));
    $$('[data-route-select]', v).forEach(input => input.onchange = () => {
      const id = input.dataset.routeSelect;
      if (input.checked && !S.routeSelection.includes(id)) {
        if (S.routeSelection.length >= 8) return toast('A route can include up to eight pickups.', true);
        S.routeSelection.push(id);
      } else {
        S.routeSelection = S.routeSelection.filter(selected => selected !== id);
      }
      render();
    });
    const plan = $('#planRoute', v);
    if (plan) plan.onclick = requestOptimizedRoute;
    const clearRoute = $('#clearRouteSelection', v);
    if (clearRoute) clearRoute.onclick = () => { S.routeSelection = []; render(); };
    const ds = $('#signupNow', v); if (ds) ds.onclick = openSignup;
  };
  const opt = (val, cur, txt) => `<option value="${val}" ${String(val) === String(cur) ? 'selected' : ''}>${txt}</option>`;
  return `${S.loc ? '' : `<div class="banner">📍 <b>Set your location</b> to see food near you, sorted by distance. <button class="btn sm" id="setLoc" style="margin-left:6px">Set location</button></div>`}
    ${S.me ? '' : `<div class="banner info">🙋 Reserving food needs a free profile (NGO or person in need). Have surplus to give? Sign up as a market vendor, wedding venue or restaurant. <button class="btn sm" id="signupNow" style="margin-left:6px">Sign up</button></div>`}
    <div class="filters">
      ${S.loc ? `<select data-f="radius" aria-label="Distance">${[2, 5, 10, 25, 50].map(r => opt(r, f.radius, `Within ${r} km`)).join('')}</select>` : ''}
      <select data-f="group" aria-label="Food type">${opt('', f.group, 'All food')}${opt('COOKED', f.group, '🍲 Cooked')}${opt('RAW', f.group, '🥬 Raw / groceries')}</select>
      ${S.loc ? `<select data-f="sort" aria-label="Sort">${opt('auto', f.sort, 'Nearest first')}${opt('soonest', f.sort, 'Expiring soonest')}</select>` : ''}
      <label class="pill"><input type="checkbox" data-f="veg" ${f.veg ? 'checked' : ''} style="width:auto"> Veg only</label>
      <label class="pill"><input type="checkbox" data-f="free" ${f.free ? 'checked' : ''} style="width:auto"> Free only</label>
    </div>
    ${canPlanRoute ? `<div class="route-toolbar card"><div><b>Plan multiple pickups</b><div class="hint">Select up to eight locations; the route returns to your saved NGO address.</div></div><div class="row wrap"><span class="badge">${S.routeSelection.length}/8 selected</span><button class="btn ghost sm" id="clearRouteSelection" ${S.routeSelection.length ? '' : 'disabled'}>Clear</button><button class="btn sm" id="planRoute" ${S.routeSelection.length ? '' : 'disabled'}>Optimize route</button></div></div>` : ''}
    <h2>${list.length ? `${list.length} listing${list.length > 1 ? 's' : ''}${S.loc ? ' near ' + esc(S.loc.label) : ''}` : 'Nothing here right now'}</h2>
    ${list.length ? `<div class="grid">${list.map(l => listingCard(l, { mine: S.me && l.org_id === S.me.id, routeSelection: canPlanRoute })).join('')}</div>`
      : `<div class="empty">No surplus food listed${S.loc ? ` within ${f.radius} km` : ''} with these filters.<br>Try a wider distance, or check back soon – listings appear as markets and wedding venues finish service.</div>`}`;
}

function openReserve(l) {
  if (!S.me) return openSignup();
  const max = l.quantity_left;
  const b = openDlg(`<h2>${l.emoji} ${esc(l.title)}</h2>
    ${foodImageHTML(l.image_id, l.title)}
    <p class="muted small" style="margin-top:-6px">${esc(l.donor_name)} · ${esc(l.address || '')}</p>
    ${freshHTML(l)}
    <h3 class="small">Pickup and drop-off route</h3>
    <div class="map-frame" id="reserveMap" role="application" aria-label="Pickup and drop-off route map"></div>
    <p class="hint">Map tiles use OpenStreetMap. Calculating a road route sends these coordinates to the public OSRM route service.</p>
    <button class="btn ghost sm" id="reserveRoute">Calculate road route</button>
    <p class="hint map-status" id="reserveMapStatus" role="status"></p>
    <form id="rf" style="margin-top:14px"><div class="f"><label for="qty">How much do you need? (${esc(l.unit)}, max ${num(max)})</label>
      <input id="qty" type="number" min="0.1" max="${max}" step="any" value="${Math.min(max, 1)}" required></div>
      <p class="preview" id="tot"></p><div id="ride"></div>
      <p class="hint">⚠️ Collect it before <b>${esc(clock(l.expires_at))}</b>. Please check smell and appearance before serving, especially for cooked food.</p>
      <div class="row"><button type="button" class="btn ghost" id="cx">Cancel</button><button class="btn" id="go">Reserve</button></div></form>`);
  initializeRouteMap($('#reserveMap', b), $('#reserveMapStatus', b), {
    name: l.donor_name, address: l.address, lat: l.lat, lng: l.lng,
  }, {
    name: S.me.name, address: S.me.address, lat: S.me.lat, lng: S.me.lng,
  }, $('#reserveRoute', b));
  handleFoodImages(b);
  const upd = () => { const q = +$('#qty', b).value || 0; $('#tot', b).innerHTML = l.is_free ? `<b>Free</b> – ${num(q)} ${esc(l.unit)}` : `Total to pay on pickup: <b>₹${num(q * l.price_per_unit)}</b>`; };
  const rideUpd = () => { $('#ride', b).innerHTML = rideBlock(l.lat, l.lng, toKg(+$('#qty', b).value || 0, l.unit)); };
  $('#qty', b).oninput = () => { upd(); rideUpd(); }; upd(); rideUpd();
  $('#cx', b).onclick = closeDlg;
  $('#rf', b).onsubmit = async e => {
    e.preventDefault(); $('#go', b).disabled = true;
    try {
      const c = await api(`/listings/${l.id}/claims?org_id=${encodeURIComponent(S.me.id)}`, { method: 'POST', body: JSON.stringify({ quantity: +$('#qty', b).value }) });
      showClaim(c, true); render();
    } catch (err) { toast(err.message, true); $('#go', b).disabled = false; }
  };
}
function showClaim(c, fresh = false) {
  const b = openDlg(`<h2>${fresh ? '✅ Reserved!' : 'Reservation'}</h2>
    <p><b>${c.emoji} ${num(c.quantity)} ${esc(c.unit)}</b> of ${esc(c.title)}<br><span class="muted small">${c.total_price ? 'Pay ₹' + num(c.total_price) + ' on pickup' : 'Free'}</span></p>
    ${foodImageHTML(c.image_id, c.title)}
    <p class="small" style="margin-bottom:4px">Show this pickup code to ${esc(c.donor_name)}:</p><p style="margin-top:0"><span class="code">${esc(c.code)}</span></p>
    <p class="small">📍 ${esc(c.pickup_address || 'Ask the donor for the address')}<br>📞 <a href="${phoneLink(c.donor_phone)}">${esc(c.donor_phone)}</a><br>⏳ Collect within <b>${fmtDur(c.minutes_left)}</b> (safe until ${esc(clock(c.expires_at))})</p>
    <div class="map-frame" id="claimMap" role="application" aria-label="Pickup and drop-off route map"></div>
    <p class="hint">Map tiles use OpenStreetMap. Calculating a road route sends these coordinates to the public OSRM route service.</p>
    <button class="btn ghost sm" id="claimRoute">Calculate road route</button>
    <p class="hint map-status" id="claimMapStatus" role="status"></p>
    ${rideBlock(c.lat, c.lng, toKg(c.quantity, c.unit))}
    <p class="hint">${c.lat ? `<a target="_blank" rel="noopener" href="https://www.openstreetmap.org/?mlat=${c.lat}&mlon=${c.lng}#map=17/${c.lat}/${c.lng}">Open on map ↗</a>` : ''}</p>
    <p style="text-align:right;margin:0"><button class="btn" id="ok">Done</button></p>`);
  initializeRouteMap($('#claimMap', b), $('#claimMapStatus', b), {
    name: c.donor_name, address: c.pickup_address, lat: c.lat, lng: c.lng,
  }, {
    name: c.receiver_name || S.me?.name, address: c.drop_address || S.me?.address, lat: c.drop_lat, lng: c.drop_lng,
  }, $('#claimRoute', b));
  handleFoodImages(b);
  $('#ok', b).onclick = closeDlg;
}

/* ------------------------------------------------------------ SHARE FOOD */
async function viewShare() {
  if (!S.catalog) S.catalog = await api('/catalog');
  if (!S.me) { afterHook = () => { $('#su2').onclick = openSignup; }; return `<div class="empty">Sign up as a market vendor, wedding venue or restaurant to share surplus food.<br><br><button class="btn" id="su2">Create donor profile</button></div>`; }
  if (!isDonor()) { afterHook = () => { $('#sw').onclick = () => { S.me = null; store.del('bc_me'); updateHeader(); openSignup(); }; }; return `<div class="empty">Your profile (<b>${KIND[S.me.kind].label}</b>) is for receiving food.<br>Only markets, wedding venues and restaurants can post surplus.<br><br><button class="btn ghost" id="sw">Switch to a donor profile</button></div>`; }

  const items = S.catalog.items, group = g => items.filter(i => i.group === g).map(i => `<option value="${i.key}">${i.emoji} ${esc(i.label)}</option>`).join('');
  afterHook = () => {
    const v = $('#view'), F = $('#sf', v);
    const cur = () => items.find(i => i.key === F.item.value);
    const calc = () => {
      const it = cur(), hrs = F.storage.value === 'COLD' ? it.cold_h : it.room_h, ago = Math.max(0, +F.ago.value || 0);
      const own = F.override.value ? Math.min(hrs, +F.override.value) : hrs, left = (own - ago) * 60;
      const bx = $('#prev', v);
      if (left < 15) { bx.className = 'banner'; bx.innerHTML = `⛔ Only ${fmtDur(Math.max(0, left))} of safe time would remain, too little to share. ${it.note ? esc(it.note) : ''}`; F.go.disabled = true; }
      else {
        const until = new Date(Date.now() + left * 60000).toISOString();
        bx.className = 'preview';
        bx.innerHTML = `⏳ Safe to eat for about <b>${fmtDur(left)}</b> more – until <b>${esc(clock(until))}</b> (${F.storage.value === 'COLD' ? 'cold storage' : 'room temp / hot-held'}).${it.note ? `<br><span class="hint">${esc(it.note)}</span>` : ''}`;
        F.go.disabled = false;
      }
    };
    const onItem = () => { const it = cur(); F.unit.value = it.default_unit; F.veg.checked = it.veg; calc(); };
    F.item.onchange = onItem;
    ['storage', 'ago', 'override'].forEach(n => F[n].oninput = calc);
    F.free.onchange = () => { $('#paid', v).hidden = F.free.checked; };
    let stagedImageId = null, stagedFileKey = '';
    F.image.onchange = () => {
      stagedImageId = null;
      stagedFileKey = '';
      const file = F.image.files[0];
      if (!file) return;
      try { validateFoodImage(file); }
      catch (error) { F.image.value = ''; toast(error.message, true); }
    };
    onItem();
    F.onsubmit = async e => {
      e.preventDefault(); F.go.disabled = true;
      const free = F.free.checked, body = {
        item_key: F.item.value, title: F.ttl.value || null, description: F.desc.value, quantity: +F.qty.value, unit: F.unit.value,
        price_per_unit: free ? 0 : +F.price.value || 0, market_price_per_unit: free || !F.market.value ? null : +F.market.value,
        storage: F.storage.value, prepared_at: new Date(Date.now() - (+F.ago.value || 0) * 3600000).toISOString(),
        safe_hours_override: F.override.value ? +F.override.value : null, is_veg: F.veg.checked,
      };
      try {
        const imageFile = F.image.files[0];
        const fileKey = imageFile ? `${imageFile.name}:${imageFile.size}:${imageFile.lastModified}` : '';
        if (imageFile && (!stagedImageId || stagedFileKey !== fileKey)) {
          stagedImageId = await uploadFoodImage(imageFile);
          stagedFileKey = fileKey;
        }
        body.image_id = stagedImageId;
        await api(`/orgs/${S.me.id}/listings`, { method: 'POST', body: JSON.stringify(body) });
        toast('Listed! Nearby NGOs and people can now reserve it.');
        S.tab = 'activity'; syncTabs(); render();
      }
      catch (err) { toast(err.message, true); F.go.disabled = false; }
    };
  };
  return `<h2>Share surplus food</h2><p class="muted" style="margin-top:-6px">Posting as <b>${esc(S.me.name)}</b>. Pickup is from your registered location.</p>
    <form id="sf" class="card" autocomplete="off">
      <div class="f"><label for="item">What food is it?</label><select id="item" name="item"><optgroup label="🍲 Cooked food">${group('COOKED')}</optgroup><optgroup label="🥬 Raw food &amp; groceries">${group('RAW')}</optgroup></select></div>
      <div class="f"><label for="ttl">Title (optional)</label><input id="ttl" name="ttl" maxlength="80" placeholder="e.g. Veg biryani from tonight's reception"></div>
      <div class="f"><label for="desc">Details (optional)</label><textarea id="desc" name="desc" rows="2" maxlength="300" placeholder="What's in it, how it's packed…"></textarea></div>
      <div class="f"><label for="image">Food photo (optional; JPG, JPEG, PNG or WebP, max 5 MB)</label><input id="image" name="image" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"><span class="hint">A clear photo helps nearby recipients identify the donation.</span></div>
      <div class="cols"><div class="f"><label for="qty">Quantity</label><input id="qty" name="qty" type="number" min="0.1" step="any" required value="10"></div>
        <div class="f"><label for="unit">Unit</label><select id="unit" name="unit">${S.catalog.units.map(u => `<option>${u}</option>`).join('')}</select></div></div>
      <div class="f"><label><input type="checkbox" name="free" checked style="width:auto"> Give it away for free</label></div>
      <div class="cols" id="paid" hidden><div class="f"><label for="price">Your price per unit (₹)</label><input id="price" name="price" type="number" min="0" step="any" value="0"></div>
        <div class="f"><label for="market">Normal market price (₹, optional)</label><input id="market" name="market" type="number" min="0" step="any"></div></div>
      <div class="cols"><div class="f"><label for="storage">How is it stored?</label><select id="storage" name="storage"><option value="ROOM">Room temp / kept hot</option><option value="COLD">Refrigerated / cold room</option></select></div>
        <div class="f"><label for="ago">Cooked / bought how many hours ago?</label><input id="ago" name="ago" type="number" min="0" step="0.25" value="0"></div></div>
      <div class="cols"><div class="f"><label for="override">Your own safe-hours limit (optional)</label><input id="override" name="override" type="number" min="0.25" step="0.25" placeholder="only to shorten"></div>
        <div class="f"><label><input type="checkbox" name="veg" style="width:auto"> Vegetarian</label><span class="hint">Auto-set from the food type. Change if needed.</span></div></div>
      <div id="prev" class="preview"></div>
      <button class="btn" name="go" style="width:100%">Publish to nearby NGOs &amp; people</button>
    </form>`;
}

/* ------------------------------------------------------------ MY ACTIVITY */
function claimCard(c, role) {
  const done = ['PICKED_UP', 'COMPLETED', 'CANCELLED'].includes(c.status);
  const stat = {
    RESERVED: '🟡 Reserved',
    CONFIRMED: '🔵 Confirmed',
    PICKED_UP: '📦 Picked up',
    COMPLETED: '✅ Completed',
    CANCELLED: '❌ Cancelled',
  }[c.status];
  const who = role === 'donor'
    ? `For <b>${esc(c.receiver_name)}</b> (${KIND[c.receiver_kind].label}) · <a href="${phoneLink(c.receiver_phone)}">${esc(c.receiver_phone)}</a>`
    : `From <b>${esc(c.donor_name)}</b> · <a href="${phoneLink(c.donor_phone)}">${esc(c.donor_phone)}</a><br>📍 ${esc(c.pickup_address)}`;
  return `<article class="card">${foodImageHTML(c.image_id, c.title)}<div class="row wrap"><b>${c.emoji} ${num(c.quantity)} ${esc(c.unit)} · ${esc(c.title)}</b><span class="badge">${stat}</span></div>
    <p class="small" style="margin:6px 0">${who}</p>
    <div class="row wrap"><span>Pickup code <span class="code" style="font-size:1.1rem;padding:4px 8px">${esc(c.code)}</span>
      <button class="btn ghost sm" data-claim-map="${esc(c.id)}">View route</button></span>
      <span class="hint">${c.total_price ? '₹' + num(c.total_price) : 'Free'}${!done ? ` · ${c.minutes_left > 0 ? fmtDur(c.minutes_left) + ' left' : 'past safe time'}` : ''}</span></div>
    <div class="row wrap" style="justify-content:flex-end;margin-top:8px">
      ${role === 'donor' && c.status === 'RESERVED' ? `<button class="btn sm" data-confirm="${esc(c.id)}">Confirm reservation</button>` : ''}
      ${role === 'donor' && c.status === 'CONFIRMED' ? `<button class="btn sm" data-pick="${esc(c.id)}">Mark picked up</button>` : ''}
      ${role === 'receiver' && c.status === 'PICKED_UP' ? `<button class="btn sm" data-complete="${esc(c.id)}">Mark completed</button>` : ''}
      ${['RESERVED', 'CONFIRMED'].includes(c.status) ? `<button class="btn danger sm" data-cancel="${esc(c.id)}">Cancel</button>` : ''}
    </div></article>`;
}
async function viewActivity() {
  if (!S.me) { afterHook = () => { $('#su2').onclick = openSignup; }; return `<div class="empty">Sign up or log in to see your reservations and listings.<br><br><button class="btn" id="su2">Sign up</button></div>`; }
  const don = isDonor();
  const [mine, listings, incoming] = await Promise.all([
    api(`/orgs/${S.me.id}/claims`), don ? api(`/orgs/${S.me.id}/listings`) : [], don ? api(`/orgs/${S.me.id}/incoming-claims`) : []]);
  afterHook = () => {
    const v = $('#view');
    $$('[data-claim-map]', v).forEach(b => b.onclick = () => openClaimMap(mine.concat(incoming).find(c => c.id === b.dataset.claimMap)));
    $$('[data-confirm]', v).forEach(b => b.onclick = async () => {
      try { await api(`/orgs/${encodeURIComponent(S.me.id)}/claims/${encodeURIComponent(b.dataset.confirm)}/confirm`, { method: 'POST' }); toast('Reservation confirmed.'); render(); }
      catch (error) { toast(error.message, true); }
    });
    $$('[data-pick]', v).forEach(b => b.onclick = async () => { try { await api(`/orgs/${S.me.id}/claims/${b.dataset.pick}/pickup`, { method: 'POST' }); toast('Marked as picked up'); render(); } catch (e) { toast(e.message, true); } });
    $$('[data-complete]', v).forEach(b => b.onclick = async () => {
      try { await api(`/orgs/${encodeURIComponent(S.me.id)}/claims/${encodeURIComponent(b.dataset.complete)}/complete`, { method: 'POST' }); toast('Reservation marked completed.'); render(); }
      catch (error) { toast(error.message, true); }
    });
    $$('[data-cancel]', v).forEach(b => b.onclick = async () => { if (!confirm('Cancel this reservation? The food goes back on the list.')) return; try { await api(`/orgs/${S.me.id}/claims/${b.dataset.cancel}/cancel`, { method: 'POST' }); toast('Reservation cancelled'); render(); } catch (e) { toast(e.message, true); } });
    $$('[data-close]', v).forEach(b => b.onclick = async () => { if (!confirm('Take this listing down?')) return; try { await api(`/orgs/${S.me.id}/listings/${b.dataset.close}/close`, { method: 'POST' }); toast('Listing removed'); render(); } catch (e) { toast(e.message, true); } });
    $$('[data-pickup-map]', v).forEach(b => b.onclick = () => openPickupMap(listings.find(l => l.id === b.dataset.pickupMap)));
    $$('[data-edit-listing]', v).forEach(b => b.onclick = () => openEditListing(listings.find(l => l.id === b.dataset.editListing)));
    $$('[data-delete-listing]', v).forEach(b => b.onclick = async () => {
      if (!confirm('Permanently delete this listing? Listings with reservation history must be taken down instead.')) return;
      try {
        await api(`/orgs/${encodeURIComponent(S.me.id)}/listings/${encodeURIComponent(b.dataset.deleteListing)}`, { method: 'DELETE' });
        toast('Listing deleted.');
        render();
      } catch (error) { toast(error.message, true); }
    });
  };
  const sec = (t, body, empty) => `<h2>${t}</h2>${body || `<p class="muted">${empty}</p>`}`;
  return `${don ? sec(`Reservations on my food (${incoming.length})`, incoming.map(c => claimCard(c, 'donor')).join(''), 'Nobody has reserved your food yet.')
    + sec(`My listings (${listings.length})`, listings.length ? `<div class="grid">${listings.map(l => `<div>${listingCard(l, { mine: true })}${l.status === 'ACTIVE' ? `<p class="row wrap" style="justify-content:flex-end;margin:6px 0 14px"><button class="btn ghost sm" data-edit-listing="${esc(l.id)}">Edit</button><button class="btn danger sm" data-delete-listing="${esc(l.id)}">Delete</button><button class="btn danger sm" data-close="${esc(l.id)}">Take down</button></p>` : '<p class="hint">Closed</p>'}</div>`).join('')}</div>` : '', 'You have not shared anything yet. Use the Share food tab.') : ''}
    ${sec(`My reservations (${mine.length})`, mine.map(c => claimCard(c, 'receiver')).join(''), 'You have not reserved any food yet. Find some in the Find food tab.')}`;
}
function openClaimMap(claim) {
  if (!claim) return;
  const b = openDlg(`<h2>Reservation route</h2>
    <p class="muted small">${esc(claim.title)} · ${esc(claim.pickup_address || '')} → ${esc(claim.drop_address || '')}</p>
    <div class="map-frame" id="activityMap" role="application" aria-label="Reservation pickup and drop-off route"></div>
    <p class="hint">Map tiles use OpenStreetMap. Calculating a road route sends these coordinates to the public OSRM route service.</p>
    <button class="btn ghost sm" id="activityRoute">Calculate road route</button>
    <p class="hint map-status" id="activityMapStatus" role="status"></p>
    <p style="text-align:right;margin-bottom:0"><button class="btn ghost" id="closeMap">Close</button></p>`);
  $('#closeMap', b).onclick = closeDlg;
  initializeRouteMap($('#activityMap', b), $('#activityMapStatus', b), {
    name: claim.donor_name, address: claim.pickup_address, lat: claim.lat, lng: claim.lng,
  }, {
    name: claim.receiver_name, address: claim.drop_address, lat: claim.drop_lat, lng: claim.drop_lng,
  }, $('#activityRoute', b));
}

/* ------------------------------------------------------------ NEARBY NETWORK */
async function viewNetwork() {
  if (!S.loc) { afterHook = () => { $('#sl').onclick = () => openLoc(); }; return `<div class="empty">Set your location to see NGOs, markets, wedding venues and restaurants around you.<br><br><button class="btn" id="sl">Set location</button></div>`; }
  const n = S.net, p = new URLSearchParams({ lat: S.loc.lat, lng: S.loc.lng, radius_km: n.radius });
  if (n.kind) p.set('kind', n.kind);
  const orgs = await api('/orgs/nearby?' + p);
  afterHook = () => { $$('[data-n]', $('#view')).forEach(el => el.onchange = () => { n[el.dataset.n] = el.dataset.n === 'radius' ? +el.value : el.value; render(); }); };
  const opt = (v, cur, t) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${t}</option>`;
  return `<h2>Nearby network</h2><p class="muted" style="margin-top:-6px">Organisations registered near <b>${esc(S.loc.label)}</b>. Call them directly to coordinate.</p>
    <div class="filters"><select data-n="kind" aria-label="Type">${opt('', n.kind, 'Everyone')}${['NGO', 'MARKET_VENDOR', 'WEDDING_VENUE', 'RESTAURANT'].map(k => opt(k, n.kind, `${KIND[k].icon} ${KIND[k].label}`)).join('')}</select>
      <select data-n="radius" aria-label="Distance">${[5, 15, 30, 60].map(r => opt(r, n.radius, `Within ${r} km`)).join('')}</select></div>
    ${orgs.length ? `<div class="grid">${orgs.map(o => `<article class="card"><div class="row"><b>${KIND[o.kind].icon} ${esc(o.name)}</b><span class="badge">${o.distance_km.toFixed(1)} km</span></div>
      <div class="muted small">${KIND[o.kind].label}${o.address ? ' · ' + esc(o.address) : ''}</div>
      <div class="row"><a class="btn ghost sm" href="${phoneLink(o.phone)}">📞 ${esc(o.phone)}</a><a class="small" target="_blank" rel="noopener" href="https://www.openstreetmap.org/?mlat=${o.lat}&mlon=${o.lng}#map=16/${o.lat}/${o.lng}">Map ↗</a></div></article>`).join('')}</div>`
      : '<div class="empty">No registered organisations in this area yet. Be the first to sign up and invite your local market or NGO.</div>'}`;
}

/* ------------------------------------------------------------ RIDE COST */
async function viewRide() {
  const r = S.ride, names = S.areas.map(a => a.name);
  if (!r.from) { r.from = (S.loc && names.includes(S.loc.label) ? S.loc.label : names[0]) || ''; }
  if (!r.to) r.to = names.find(n => n !== r.from) || r.from;
  const opt = (cur, n) => `<option ${n === cur ? 'selected' : ''}>${esc(n)}</option>`;
  afterHook = () => {
    const v = $('#view'), draw = () => {
      const a = areaByName($('#rf', v).value), b = areaByName($('#rt', v).value), kg = Math.max(0.1, +$('#rkg', v).value || 0.1);
      r.from = a.name; r.to = b.name; r.kg = kg;
      $('#rout', v).innerHTML = rideHTML(roadKm(a.lat, a.lng, b.lat, b.lng), kg);
    };
    ['rf', 'rt', 'rkg'].forEach(id => { $('#' + id, v).oninput = draw; }); draw();
  };
  if (!names.length) return '<div class="empty">Could not load the Belagavi area list. Check your connection and reopen this tab.</div>';
  return `<h2>Ride cost</h2><p class="muted" style="margin-top:-6px">Estimate what a Rapido or Uber ride costs to move food between two parts of Belagavi.</p>
    <div class="card"><div class="cols"><div class="f"><label for="rf">Pickup from</label><select id="rf">${names.map(n => opt(r.from, n)).join('')}</select></div>
      <div class="f"><label for="rt">Deliver to</label><select id="rt">${names.map(n => opt(r.to, n)).join('')}</select></div></div>
      <div class="f"><label for="rkg">Load (kg). 1 plate is about 0.4 kg</label><input id="rkg" type="number" min="0.1" step="any" value="${r.kg}"></div></div>
    <div id="rout"></div>`;
}

/* ------------------------------------------------------------ SHELF-LIFE GUIDE */
async function viewGuide() {
  if (!S.catalog) S.catalog = await api('/catalog');
  const row = i => `<tr><td>${i.emoji} ${esc(i.label)}${i.veg ? '' : ' <span class="badge nonveg">Non-veg</span>'}</td><td>${fmtDur(i.room_h * 60)}</td><td>${fmtDur(i.cold_h * 60)}</td><td class="small muted">${esc(i.note)}</td></tr>`;
  const tbl = (g, t) => `<h2>${t}</h2><div class="card tablewrap"><table><thead><tr><th>Food</th><th>Room temp / hot</th><th>Fridge / cold</th><th>Note</th></tr></thead><tbody>${S.catalog.items.filter(i => i.group === g).map(row).join('')}</tbody></table></div>`;
  return `<div class="banner info"><b>How long does it stay good?</b> BhojanChain counts from when the food was cooked (or bought) and uses conservative food-safety limits. Every listing shows a live countdown and the time it is safe until. Donors can shorten the limit but never extend it, and expired food disappears automatically.</div>
    ${tbl('COOKED', '🍲 Cooked food')}${tbl('RAW', '🥬 Raw food &amp; groceries')}
    <p class="hint">These are guidelines, not guarantees. Hot weather, open containers and long transport shorten safe time. Always check smell, colour and texture, and reheat cooked food until steaming hot. When in doubt, throw it out.</p>`;
}

/* ------------------------------------------------------------ boot */
loadAreas().then(() => {
  updateHeader(); syncTabs(); render();
  if (S.me?.must_change_password) openChangePassword();
});

/* ------------------------------------------------------------ live updates */
/* Every 15 seconds (and when the app comes back to the screen) re-read the lists so food listed or reserved on any other phone appears without a refresh. */
const LIVE_TABS = ['find', 'activity', 'network'];
function liveRefresh() { if (!document.hidden && !dlg.open && LIVE_TABS.includes(S.tab)) render(true); }
setInterval(liveRefresh, 15000);
document.addEventListener('visibilitychange', liveRefresh);
window.addEventListener('online', liveRefresh);
