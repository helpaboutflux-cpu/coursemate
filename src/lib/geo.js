// Geodesic helpers: Haversine distance + exact shortest-route search over small stop sets.

export function haversineKm(a, b) {
  const R = 6371.0;
  const toRad = (d) => (d * Math.PI) / 180;
  const p1 = toRad(a.lat), p2 = toRad(b.lat);
  const dp = toRad(b.lat - a.lat), dl = toRad(b.lon - a.lon);
  const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function round1(n) { return Math.round(n * 10) / 10; }
export function round2(n) { return Math.round(n * 100) / 100; }

export function pathKm(stops) {
  let km = 0;
  for (let i = 1; i < stops.length; i++) km += haversineKm(stops[i - 1], stops[i]);
  return km;
}

function permutations(arr) {
  if (arr.length <= 1) return [arr.slice()];
  const out = [];
  for (let i = 0; i < arr.length; i++) {
    const rest = arr.slice(0, i).concat(arr.slice(i + 1));
    for (const p of permutations(rest)) out.push([arr[i], ...p]);
  }
  return out;
}

/**
 * Exact shortest open path over the given stops (Haversine), optionally honouring
 * allowed position ranges per role so meal/cafe/evening slots stay sensible.
 * @param {Array<{role:string,lat:number,lon:number}>} stops
 * @param {Record<string, number[]>|null} allowed role -> allowed output positions
 */
export function shortestOrder(stops, allowed) {
  const n = stops.length;
  if (n <= 1) return { order: stops.map((_, i) => i), km: 0 };
  let best = null;
  for (const perm of permutations(stops.map((_, i) => i))) {
    if (allowed) {
      let ok = true;
      for (let pos = 0; pos < n; pos++) {
        const role = stops[perm[pos]].role;
        const a = allowed[role];
        if (a && !a.includes(pos)) { ok = false; break; }
      }
      if (!ok) continue;
    }
    const km = pathKm(perm.map((i) => stops[i]));
    if (!best || km < best.km - 1e-9) best = { order: perm, km };
  }
  if (!best) best = { order: stops.map((_, i) => i), km: pathKm(stops) };
  return { order: best.order, km: round2(best.km) };
}

export function legInfo(km) {
  const routeKm = km * 1.28; // straight-line -> street distance approximation
  if (km < 1.6) {
    return { mode: "walk", label: "도보", minutes: Math.max(3, Math.round((routeKm / 4.4) * 60)) };
  }
  return { mode: "car", label: "차량", minutes: Math.max(5, Math.round((routeKm / 22) * 60)) };
}

export function coordLabel(c) {
  if (!c) return "위치 미상";
  if (c.precision === "exact") return "OSM 정확 좌표";
  if (c.precision === "neighborhood") return `OSM 동네 기준 · ${c.label || ""}`.trim();
  return `시 중심 기준 · ${c.label || ""}`.trim();
}
