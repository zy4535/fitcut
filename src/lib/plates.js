// plates.js — which plates go on each side of the bar.
const PLATES = { imperial: [45, 35, 25, 10, 5, 2.5], metric: [25, 20, 15, 10, 5, 2.5, 1.25] };

/* total and bar in the person's own unit. Returns the plates for ONE side,
   heaviest first; [] for the empty bar; null when standard plates can't make it. */
export function platesPerSide(total, bar, units) {
  let side = (total - bar) / 2;
  if (!(side >= 0)) return null;
  const out = [];
  for (const p of PLATES[units]) while (side >= p - 1e-6) { out.push(p); side -= p; }
  return side > 0.01 ? null : out;
}
// [45, 45, 10] -> "2×45 + 10"
export function plateText(list) {
  const groups = [];
  for (const p of list) { const g = groups[groups.length - 1]; if (g && g[0] === p) g[1]++; else groups.push([p, 1]); }
  return groups.map(([p, n]) => (n > 1 ? `${n}×${p}` : String(p))).join(" + ");
}
