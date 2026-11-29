// ─────────────────────────────────────────────────────────────
// wikipedia.js — trouver les lieux historiques le long de la trace
//
// Étape 1 : GeoSearch — "quels articles Wikipédia sont à moins de
//           300 m de ce point ?" (répété tous les 250 m de la trace)
// Étape 2 : on garde ceux qui sont vraiment proches de la trace
//           (≤ 150 m par défaut) et on calcule leur km.
// Étape 3 : on récupère le résumé (3 premières phrases) + la
//           description courte, et on écarte les lieux sans intérêt
//           historique (communes, gares, routes…).
// ─────────────────────────────────────────────────────────────
import { cumulative, resample, distanceToRoute } from './geo';

const API = 'https://fr.wikipedia.org/w/api.php';
// Wikipédia demande qu'on s'identifie poliment
const HEADERS = { 'Api-User-Agent': "FilHistoire/0.1 (projet personnel d'audioguide)" };

const SAMPLE_STEP = 250; // m entre deux recherches
const SEARCH_RADIUS = 300; // m autour de chaque point échantillonné

// Descriptions qu'on écarte (ce n'est pas du patrimoine)
const EXCLUDE = [
  /commune/i, /\bgare\b/i, /station/i, /ligne\b/i, /arrêt/i, /aéroport/i,
  /autoroute/i, /route (départementale|nationale)/i, /entreprise/i,
  /club/i, /établissement scolaire/i, /\blycée\b/i, /\bcollège\b/i,
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(params) {
  const qs = new URLSearchParams({ format: 'json', origin: '*', ...params });
  const res = await fetch(`${API}?${qs}`, { headers: HEADERS });
  if (!res.ok) throw new Error(`Wikipédia a répondu ${res.status}`);
  return res.json();
}

async function geosearch(p) {
  const data = await api({
    action: 'query',
    list: 'geosearch',
    gscoord: `${p.lat}|${p.lon}`,
    gsradius: String(SEARCH_RADIUS),
    gslimit: '50',
  });
  return data.query?.geosearch ?? [];
}

// Résumé + description, par paquets de 20 articles (limite de l'API)
async function details(pageids) {
  const out = {};
  for (let i = 0; i < pageids.length; i += 20) {
    const chunk = pageids.slice(i, i + 20);
    const data = await api({
      action: 'query',
      prop: 'extracts|description',
      pageids: chunk.join('|'),
      exintro: '1',
      explaintext: '1',
      exsentences: '3',
      exlimit: '20',
    });
    Object.assign(out, data.query?.pages ?? {});
  }
  return out;
}

// Rend le texte agréable à écouter : on retire les parenthèses
// (prononciation, dates de naissance…) et on limite la longueur.
function cleanForSpeech(text = '') {
  let t = text.replace(/\s*\([^()]*\)/g, '').replace(/\s+/g, ' ').trim();
  if (t.length > 450) t = t.slice(0, t.lastIndexOf('.', 450) + 1) || t.slice(0, 450);
  return t;
}

/**
 * Trouve les lieux le long d'une trace.
 * @param points    [{lat, lon}, ...]
 * @param onProgress(fraction 0..1, message)
 * @param maxDistance  distance max à la trace, en m
 * @returns [{id, title, lat, lon, km, distance, description, text, selected}]
 */
export async function findPois(points, { onProgress = () => {}, maxDistance = 150 } = {}) {
  const cum = cumulative(points);
  const samples = resample(points, SAMPLE_STEP);

  // 1. Recherche autour de chaque point échantillonné
  const candidates = new Map(); // pageid → résultat (évite les doublons)
  for (let i = 0; i < samples.length; i++) {
    onProgress((i / samples.length) * 0.8, `Recherche des lieux… ${i + 1}/${samples.length}`);
    for (const r of await geosearch(samples[i])) candidates.set(r.pageid, r);
    await sleep(80); // on reste raisonnable avec les serveurs de Wikipédia
  }

  // 2. Distance réelle à la trace + km
  const near = [];
  for (const c of candidates.values()) {
    const { dist, along } = distanceToRoute({ lat: c.lat, lon: c.lon }, points, cum);
    if (dist <= maxDistance) near.push({ ...c, dist, along });
  }

  // 3. Résumés + filtrage
  onProgress(0.85, 'Lecture des articles…');
  const pages = await details(near.map((c) => c.pageid));

  const pois = near
    .map((c) => {
      const page = pages[c.pageid] || {};
      return {
        id: String(c.pageid),
        title: c.title,
        lat: c.lat,
        lon: c.lon,
        km: Math.round(c.along / 100) / 10, // arrondi à 0,1 km
        distance: Math.round(c.dist),
        description: page.description || '',
        text: cleanForSpeech(page.extract),
        selected: true,
      };
    })
    .filter((p) => p.text.length > 40) // pas de résumé = rien à raconter
    .filter((p) => !EXCLUDE.some((re) => re.test(p.description)))
    .sort((a, b) => a.km - b.km);

  onProgress(1, `${pois.length} lieux trouvés`);
  return pois;
}

// Le texte lu à voix haute au passage
export function speechFor(poi) {
  return `${poi.title}. ${poi.text}`;
}
