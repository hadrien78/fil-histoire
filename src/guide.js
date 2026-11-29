// ─────────────────────────────────────────────────────────────
// guide.js — le cœur de l'audioguide
//
// Pendant la course, le téléphone nous envoie ta position tous les
// ~15 m, MÊME écran verrouillé (tâche de fond). À chaque position :
//   → y a-t-il un lieu pas encore annoncé à moins de 80 m ?
//   → si oui, on le lit à voix haute et on le marque "annoncé".
//
// Pourquoi pas le geofencing dont on a parlé ? Sur iPhone, les zones
// se déclenchent parfois avec 20 s à plusieurs minutes de retard : à
// 12 km/h tu serais déjà loin. Comme Strava allume déjà le GPS, suivre
// la position directement ne coûte presque rien de plus, et c'est
// précis au passage.
// ─────────────────────────────────────────────────────────────
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import * as Speech from 'expo-speech';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { haversine } from './geo';
import { speechFor } from './wikipedia';

export const TASK = 'fil-histoire-guide';
const STATE_KEY = 'activeGuide';
const TRIGGER_RADIUS = 80; // m : distance à laquelle on parle

let state = null; // { routeId, pois: [...], announced: [ids] }
let foregroundSub = null; // abonnement GPS en mode "écran allumé"

async function getState() {
  if (!state) state = JSON.parse((await AsyncStorage.getItem(STATE_KEY)) || 'null');
  return state;
}

async function setState(s) {
  state = s;
  if (s) await AsyncStorage.setItem(STATE_KEY, JSON.stringify(s));
  else await AsyncStorage.removeItem(STATE_KEY);
}

// Appelée à chaque nouvelle position GPS (fond OU premier plan)
export async function handlePosition({ latitude, longitude }) {
  const s = await getState();
  if (!s) return;
  if (await Speech.isSpeakingAsync()) return; // on ne coupe pas un récit en cours

  const here = { lat: latitude, lon: longitude };
  const next = s.pois.find(
    (p) => !s.announced.includes(p.id) && haversine(here, p) <= TRIGGER_RADIUS
  );
  if (!next) return;

  await setState({ ...s, announced: [...s.announced, next.id] });
  Speech.speak(speechFor(next), { language: 'fr-FR', rate: 1.0 });
}

// La tâche de fond DOIT être déclarée au chargement de l'app (pas dans
// un bouton) : le système peut relancer l'app en arrière-plan juste
// pour exécuter cette fonction.
TaskManager.defineTask(TASK, async ({ data, error }) => {
  if (error) return;
  const loc = data?.locations?.[data.locations.length - 1];
  if (loc) await handlePosition(loc.coords);
});

/**
 * Démarre le guide pour un parcours.
 * @returns 'background' (écran verrouillé OK) ou 'foreground' (garder l'écran allumé)
 */
export async function startGuide(route) {
  await stopGuide();
  await setState({
    routeId: route.id,
    pois: route.pois.filter((p) => p.selected),
    announced: [],
  });

  // 1. Autorisation "pendant l'utilisation"
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') throw new Error('Localisation refusée : impossible de guider.');

  // 2. Autorisation "toujours" + tâche de fond
  try {
    const bg = await Location.requestBackgroundPermissionsAsync();
    if (bg.status !== 'granted') throw new Error('bg refusée');
    await Location.startLocationUpdatesAsync(TASK, {
      accuracy: Location.Accuracy.High,
      distanceInterval: 15, // une position tous les 15 m
      activityType: Location.ActivityType.Fitness, // iOS : optimise pour le sport
      pausesUpdatesAutomatically: false, // iOS : ne pas couper aux ravitos
      showsBackgroundLocationIndicator: true, // iOS : pastille bleue = transparence
      foregroundService: {
        // Android : notification obligatoire pour garder le GPS en fond
        notificationTitle: "Fil d'Histoire",
        notificationBody: 'Guide actif : je te raconte les lieux au passage.',
      },
    });
    return 'background';
  } catch (e) {
    // 3. Plan B (ex. dans Expo Go) : suivi seulement écran allumé
    foregroundSub = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, distanceInterval: 15 },
      (loc) => handlePosition(loc.coords)
    );
    return 'foreground';
  }
}

export async function stopGuide() {
  Speech.stop();
  if (foregroundSub) {
    foregroundSub.remove();
    foregroundSub = null;
  }
  if (await TaskManager.isTaskRegisteredAsync(TASK)) {
    await Location.stopLocationUpdatesAsync(TASK);
  }
  await setState(null);
}

export async function activeRouteId() {
  return (await getState())?.routeId ?? null;
}
