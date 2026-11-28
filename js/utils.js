// Hjælpefunktioner – rene funktioner uden DOM-afhængighed.

export function uid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

export function todayISO() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return d.getFullYear() + '-' + m + '-' + day;
}

export function fmtDate(iso) {
  if (!iso) return '';
  const parts = String(iso).split('-');
  if (parts.length !== 3) return iso;
  return parts[2] + '-' + parts[1] + '-' + parts[0];
}

export function parseNum(str) {
  if (str == null) return null;
  if (typeof str === 'number') return isFinite(str) ? str : null;
  const s = String(str).trim().replace(',', '.');
  if (s === '') return null;
  const n = Number(s);
  return isFinite(n) ? n : null;
}

// Dansk talvisning: decimaltegn = komma
export function fmt(n) {
  if (n == null || !isFinite(n)) return '0';
  const s = Number.isInteger(n) ? String(n) : String(parseFloat(n.toFixed(2)));
  return s.replace('.', ',');
}

export function fmtInput(n) {
  if (n == null) return '';
  return String(n).replace('.', ',');
}

export function displayPair(p) {
  const a = (p.p1 || '').trim();
  const b = (p.p2 || '').trim();
  if (a && b) return a + ' & ' + b;
  if (a) return a;
  if (b) return b;
  return '(ingen navne)';
}
