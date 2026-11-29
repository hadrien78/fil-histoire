// ─────────────────────────────────────────────────────────────
// storage.js — sauvegarde sur le téléphone
// AsyncStorage = un petit "tiroir" clé → texte, qui survit à la
// fermeture de l'app. On y range les parcours préparés pour que le
// guide fonctionne SANS réseau pendant la course.
// ─────────────────────────────────────────────────────────────
import AsyncStorage from '@react-native-async-storage/async-storage';

const ROUTES_KEY = 'routes'; // liste résumée des parcours
const routeKey = (id) => `route:${id}`; // détail d'un parcours

export async function listRoutes() {
  return JSON.parse((await AsyncStorage.getItem(ROUTES_KEY)) || '[]');
}

export async function saveRoute(route) {
  // route = { id, name, km, pois: [...] }
  await AsyncStorage.setItem(routeKey(route.id), JSON.stringify(route));
  const list = (await listRoutes()).filter((r) => r.id !== route.id);
  list.unshift({ id: route.id, name: route.name, km: route.km, count: route.pois.length });
  await AsyncStorage.setItem(ROUTES_KEY, JSON.stringify(list));
}

export async function loadRoute(id) {
  return JSON.parse((await AsyncStorage.getItem(routeKey(id))) || 'null');
}

export async function deleteRoute(id) {
  await AsyncStorage.removeItem(routeKey(id));
  const list = (await listRoutes()).filter((r) => r.id !== id);
  await AsyncStorage.setItem(ROUTES_KEY, JSON.stringify(list));
}
