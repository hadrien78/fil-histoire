// ─────────────────────────────────────────────────────────────
// geo.js — les maths de la carte
// Tout ce qui touche aux distances entre points GPS.
// Aucune dépendance : ce sont juste des formules.
// ─────────────────────────────────────────────────────────────

const R = 6371000; // rayon moyen de la Terre, en mètres
const toRad = (d) => (d * Math.PI) / 180;

// Distance "à vol d'oiseau" entre deux points {lat, lon}, en mètres.
// Formule de haversine : précise au mètre près sur quelques km.
export function haversine(a, b) {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Distance cumulée depuis le départ pour chaque point de la trace.
// cum[i] = nombre de mètres parcourus quand on arrive au point i.
// Sert à dire "ce monument est au km 3,4".
export function cumulative(points) {
  const cum = [0];
  for (let i = 1; i < points.length; i++) {
    cum.push(cum[i - 1] + haversine(points[i - 1], points[i]));
  }
  return cum;
}

// Rééchantillonne la trace : un point tous les `step` mètres.
// Une trace GPX a souvent un point tous les 2-5 m : trop pour interroger
// Wikipédia à chaque fois. On garde un point tous les ~250 m.
export function resample(points, step) {
  if (points.length === 0) return [];
  const out = [points[0]];
  let sinceLast = 0;
  for (let i = 1; i < points.length; i++) {
    sinceLast += haversine(points[i - 1], points[i]);
    if (sinceLast >= step) {
      out.push(points[i]);
      sinceLast = 0;
    }
  }
  const last = points[points.length - 1];
  if (out[out.length - 1] !== last) out.push(last);
  return out;
}

// Distance la plus courte entre un point p et la trace, et à quel km
// de la trace se trouve ce point le plus proche.
// Principe : on teste chaque segment [A, B] de la trace et on projette p
// dessus. Sur quelques centaines de mètres la Terre est "plate", donc on
// convertit les coordonnées en mètres (x, y) autour de p.
export function distanceToRoute(p, points, cum) {
  const kx = Math.cos(toRad(p.lat)) * ((R * Math.PI) / 180); // m par degré de longitude
  const ky = (R * Math.PI) / 180; // m par degré de latitude
  const xy = (q) => ({ x: (q.lon - p.lon) * kx, y: (q.lat - p.lat) * ky });

  let best = { dist: Infinity, along: 0 };
  for (let i = 0; i < points.length - 1; i++) {
    const a = xy(points[i]);
    const b = xy(points[i + 1]);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    // t = position du projeté sur le segment (0 = en A, 1 = en B)
    let t = len2 === 0 ? 0 : -(a.x * dx + a.y * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const px = a.x + t * dx;
    const py = a.y + t * dy;
    const dist = Math.hypot(px, py); // p est à l'origine (0, 0)
    if (dist < best.dist) {
      best = { dist, along: cum[i] + t * Math.sqrt(len2) };
    }
  }
  return best;
}
