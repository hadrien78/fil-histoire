// ─────────────────────────────────────────────────────────────
// gpx.js — lecture d'un fichier GPX
// Un GPX est un fichier texte (XML) qui contient des lignes comme :
//   <trkpt lat="45.5646" lon="5.9178"> ... </trkpt>   (trace d'activité)
//   <rtept lat="45.5646" lon="5.9178"> ... </rtept>   (itinéraire)
// React Native n'a pas de lecteur XML intégré, et on n'a besoin que de
// lat/lon : une expression régulière suffit et reste très rapide.
// ─────────────────────────────────────────────────────────────

export function parseGpx(xml) {
  const points = [];
  const pointTag = /<(trkpt|rtept)\b([^>]*)>/g; // chaque balise de point
  let m;
  while ((m = pointTag.exec(xml)) !== null) {
    const attrs = m[2];
    const lat = parseFloat((attrs.match(/lat\s*=\s*["']([^"']+)["']/) || [])[1]);
    const lon = parseFloat((attrs.match(/lon\s*=\s*["']([^"']+)["']/) || [])[1]);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      const prev = points[points.length - 1];
      // on ignore les doublons consécutifs (montre à l'arrêt)
      if (!prev || prev.lat !== lat || prev.lon !== lon) points.push({ lat, lon });
    }
  }

  // Le premier <name> du fichier = nom de la trace (Strava le remplit)
  const nameMatch = xml.match(/<name>\s*(?:<!\[CDATA\[)?([^<\]]*)/);
  const name = nameMatch && nameMatch[1].trim() ? nameMatch[1].trim() : 'Ma trace';

  if (points.length < 2) {
    throw new Error("Aucun point GPS trouvé : ce fichier n'est pas un GPX de trace.");
  }
  return { name, points };
}
