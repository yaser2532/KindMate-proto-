// KindMate In-Browser Validation Smoke Tests (external module so strict CSP script-src 'self' allows execution)

const SERVICE_AREA_CENTER = { lat: 12.6819, lng: 78.6203 };
const MAX_DAYS_AHEAD = 60;

function getIstDateString(offsetDays = 0) {
  const now = new Date(Date.now() + offsetDays * 86400000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return `${y}-${m}-${d}`;
}

function normalizeIndianMobile(raw) {
  if (!raw) return null;
  let digits = String(raw).replace(/[\s\-()]+/g, '');
  if (digits.startsWith('+91')) digits = digits.slice(3);
  else if (digits.startsWith('91') && digits.length === 12) digits = digits.slice(2);
  if (digits.startsWith('0') && digits.length === 11) digits = digits.slice(1);
  if (!/^[6-9]\d{9}$/.test(digits)) return null;
  if (/^(\d)\1{9}$/.test(digits)) return null;
  return `+91${digits}`;
}

function isValidBookingDate(dateStr) {
  const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) {
    return false;
  }
  return dateStr >= getIstDateString(0) && dateStr <= getIstDateString(MAX_DAYS_AHEAD);
}

function roundCoord6(n) {
  return Math.round(n * 1e6) / 1e6;
}

function isValidLatLngPair(lat, lng) {
  const hasLat = lat !== undefined && lat !== null && lat !== '';
  const hasLng = lng !== undefined && lng !== null && lng !== '';
  if (!hasLat && !hasLng) return { ok: true };
  if (hasLat !== hasLng) return { ok: false };
  const latNum = Number(lat);
  const lngNum = Number(lng);
  if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) return { ok: false };
  if (latNum < 6 || latNum > 37 || lngNum < 68 || lngNum > 98) return { ok: false };
  return { ok: true, lat: roundCoord6(latNum), lng: roundCoord6(lngNum) };
}

function distanceKm(a, b) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s1 = Math.sin(dLat / 2);
  const s2 = Math.sin(dLng / 2);
  const c = s1 * s1 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * s2 * s2;
  return 2 * R * Math.atan2(Math.sqrt(c), Math.sqrt(1 - c));
}

function isValidMapsUrl(urlStr) {
  try {
    const parsed = new URL(String(urlStr).trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();
    if (host === 'maps.app.goo.gl') return path.length > 1;
    if (host === 'goo.gl') return path.startsWith('/maps');
    if (host === 'maps.google.com') return true;
    if (host === 'google.com' || host === 'www.google.com') return path.startsWith('/maps');
    return false;
  } catch {
    return false;
  }
}

function sanitizeCellForSheet(value) {
  const str = String(value ?? '').trim();
  return str && /^[=+\-@]/.test(str) ? `'${str}` : str;
}

function isAllowedImageMagicBytes(bytes) {
  if (!bytes || bytes.length < 12) return false;
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng =
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  const isWebp =
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50;
  return isJpeg || isPng || isWebp;
}

const results = [];
function test(name, fn) {
  try {
    fn();
    results.push({ name, pass: true });
  } catch (err) {
    results.push({ name, pass: false, detail: err instanceof Error ? err.message : String(err) });
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

test('Mobile normalization accepts valid Indian numbers and rejects invalid ones', () => {
  assert(normalizeIndianMobile('+91 98765 43210') === '+919876543210', '+91 spaced failed');
  assert(normalizeIndianMobile('09876543210') === '+919876543210', 'leading 0 failed');
  assert(normalizeIndianMobile('919876543210') === '+919876543210', '91 prefix failed');
  assert(normalizeIndianMobile('9999999999') === null, 'all-same digit accepted');
  assert(normalizeIndianMobile('5123456789') === null, 'starts with 5 accepted');
  assert(normalizeIndianMobile('1234567890') === null, 'starts with 1 accepted');
  assert(normalizeIndianMobile('98765') === null, 'short number accepted');
});

test('IST booking dates enforce [today .. today + 60] and calendar validity', () => {
  assert(isValidBookingDate(getIstDateString(0)) === true, 'today IST rejected');
  assert(isValidBookingDate(getIstDateString(60)) === true, 'today+60 IST rejected');
  assert(isValidBookingDate(getIstDateString(-1)) === false, 'yesterday IST accepted');
  assert(isValidBookingDate(getIstDateString(61)) === false, 'today+61 IST accepted');
  assert(isValidBookingDate('2026-02-30') === false, 'invalid Feb 30 accepted');
});

test('India coordinate bounds allow valid or empty pairs and reject half/outside pairs', () => {
  const empty = isValidLatLngPair(null, null);
  assert(empty.ok === true && empty.lat === undefined, 'both-null failed');

  const valid = isValidLatLngPair(12.68191234, 78.62039876);
  assert(valid.ok === true && valid.lat === 12.681912 && valid.lng === 78.620399, 'rounding failed');

  assert(isValidLatLngPair(12.6819, null).ok === false, 'half pair accepted');
  assert(isValidLatLngPair(40.7128, 78.6203).ok === false, 'outside India lat accepted');
  assert(isValidLatLngPair(12.6819, 50.0).ok === false, 'outside India lng accepted');
  assert(distanceKm(SERVICE_AREA_CENTER, { lat: 12.9165, lng: 79.1325 }) > 15, 'distance check failed');
});

test('Google Maps URL allow-list rejects http:// and arbitrary domains', () => {
  assert(isValidMapsUrl('https://maps.app.goo.gl/abc123') === true, 'shortlink rejected');
  assert(isValidMapsUrl('https://www.google.com/maps?q=12.6819,78.6203') === true, 'google.com/maps rejected');
  assert(isValidMapsUrl('https://goo.gl/maps/xyz') === true, 'goo.gl/maps rejected');
  assert(isValidMapsUrl('https://maps.google.com/?q=Vaniyambadi') === true, 'maps.google.com rejected');
  assert(isValidMapsUrl('http://www.google.com/maps?q=12,78') === false, 'http URL accepted');
  assert(isValidMapsUrl('https://evil.example/maps') === false, 'evil domain accepted');
  assert(isValidMapsUrl('javascript:alert(1)') === false, 'javascript URL accepted');
});

test('Sheet formula-injection sanitizer prefixes =, +, -, @', () => {
  assert(sanitizeCellForSheet('=CMD()') === "'=CMD()", '= prefix failed');
  assert(sanitizeCellForSheet('+1+1') === "'+1+1", '+ prefix failed');
  assert(sanitizeCellForSheet('-2+3') === "'-2+3", '- prefix failed');
  assert(sanitizeCellForSheet('@SUM(A1)') === "'@SUM(A1)", '@ prefix failed');
  assert(sanitizeCellForSheet('  12 Gandhi Road  ') === '12 Gandhi Road', 'normal text altered');
});

test('Photo magic-byte verification accepts JPEG/PNG/WEBP and rejects SVG/text spoofing', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');

  assert(isAllowedImageMagicBytes(jpeg) === true, 'JPEG rejected');
  assert(isAllowedImageMagicBytes(png) === true, 'PNG rejected');
  assert(isAllowedImageMagicBytes(webp) === true, 'WEBP rejected');
  assert(isAllowedImageMagicBytes(svg) === false, 'SVG accepted as photo');
});

const summaryEl = document.getElementById('smoke-summary');
const listEl = document.getElementById('smoke-results');
const passed = results.filter((r) => r.pass).length;
const allPass = passed === results.length;

if (summaryEl) {
  summaryEl.textContent = `${passed} / ${results.length} smoke test suites passed`;
  summaryEl.className = `summary ${allPass ? 'pass' : 'fail'}`;
}

if (listEl) {
  results.forEach((r) => {
    const li = document.createElement('li');
    li.className = r.pass ? 'pass' : 'fail';
    li.textContent = `${r.pass ? 'PASS' : 'FAIL'} — ${r.name}${r.detail ? ` (${r.detail})` : ''}`;
    listEl.appendChild(li);
  });
}
