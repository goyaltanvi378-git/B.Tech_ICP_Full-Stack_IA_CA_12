// All money from the backend is in PAISE (₹1 = 100). Convert only for display.
const full = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const fullDec = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });

export const paiseToRupees = (p) => (Number(p) || 0) / 100;
export const rupeesToPaise = (r) => Math.round((Number(r) || 0) * 100);

export const formatINR = (paise, { decimals = false } = {}) =>
  (decimals ? fullDec : full).format(paiseToRupees(paise));

// ₹1.4 Cr / ₹2.5 L style for cards
export const formatCompactINR = (paise) => {
  const r = paiseToRupees(paise);
  const abs = Math.abs(r);
  const trim = (n) => String(parseFloat(n.toFixed(2)));
  if (abs >= 1e7) return `₹${trim(r / 1e7)} Cr`;
  if (abs >= 1e5) return `₹${trim(r / 1e5)} L`;
  return full.format(r);
};

export const formatPct = (n, d = 1) => `${(Number(n) || 0).toFixed(d)}%`;
export const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
