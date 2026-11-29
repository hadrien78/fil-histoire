// ─────────────────────────────────────────────────────────────
// App.js — l'interface
// Deux écrans, sans bibliothèque de navigation (on reste simple) :
//   • Accueil : importer un GPX + liste des parcours préparés
//   • Parcours : liste des lieux (à cocher / écouter) + démarrer le guide
// ─────────────────────────────────────────────────────────────
import React, { useEffect, useState } from 'react';
import {
  Alert, FlatList, Pressable, StyleSheet, Switch, Text, View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as DocumentPicker from 'expo-document-picker';
import * as Speech from 'expo-speech';

import './src/guide'; // ⚠️ importé dès le lancement : déclare la tâche de fond
import { startGuide, stopGuide, activeRouteId } from './src/guide';
import { parseGpx } from './src/gpx';
import { cumulative } from './src/geo';
import { findPois, speechFor } from './src/wikipedia';
import { listRoutes, saveRoute, loadRoute, deleteRoute } from './src/storage';

export default function App() {
  const [routes, setRoutes] = useState([]); // parcours enregistrés
  const [route, setRoute] = useState(null); // parcours ouvert
  const [progress, setProgress] = useState(null); // message pendant l'import
  const [guiding, setGuiding] = useState(null); // id du parcours guidé
  const [mode, setMode] = useState(null); // 'background' | 'foreground'

  useEffect(() => {
    listRoutes().then(setRoutes);
    activeRouteId().then(setGuiding);
  }, []);

  // ── Import : GPX → points → lieux Wikipédia → sauvegarde ──
  async function importGpx() {
    const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
    if (res.canceled) return;
    try {
      setProgress('Lecture du fichier…');
      // fetch sait lire un fichier local (file://) : pas besoin d'expo-file-system
      const xml = await (await fetch(res.assets[0].uri)).text();
      const { name, points } = parseGpx(xml);
      const cum = cumulative(points);
      const pois = await findPois(points, {
        onProgress: (f, msg) => setProgress(`${Math.round(f * 100)} % — ${msg}`),
      });
      const newRoute = {
        id: String(Date.now()),
        name,
        km: Math.round(cum[cum.length - 1] / 100) / 10,
        pois,
      };
      await saveRoute(newRoute);
      setRoutes(await listRoutes());
      setRoute(newRoute);
    } catch (e) {
      Alert.alert('Import impossible', e.message);
    } finally {
      setProgress(null);
    }
  }

  // ── Cocher / décocher un lieu ──
  async function toggle(poiId) {
    const updated = {
      ...route,
      pois: route.pois.map((p) => (p.id === poiId ? { ...p, selected: !p.selected } : p)),
    };
    setRoute(updated);
    await saveRoute(updated);
  }

  // ── Démarrer / arrêter le guide ──
  async function toggleGuide() {
    try {
      if (guiding === route.id) {
        await stopGuide();
        setGuiding(null);
        setMode(null);
      } else {
        const m = await startGuide(route);
        setGuiding(route.id);
        setMode(m);
        if (m === 'foreground') {
          Alert.alert(
            'Mode écran allumé',
            "Le suivi en arrière-plan n'est pas disponible (Expo Go ou autorisation « Toujours » refusée). Garde l'écran allumé pour ce test."
          );
        }
      }
    } catch (e) {
      Alert.alert('Guide', e.message);
    }
  }

  async function removeRoute(id) {
    await deleteRoute(id);
    setRoutes(await listRoutes());
  }

  // ───────────────────── Écran Parcours ─────────────────────
  if (route) {
    const selected = route.pois.filter((p) => p.selected).length;
    const isActive = guiding === route.id;
    return (
      <SafeAreaProvider>
        <SafeAreaView style={s.screen}>
          <StatusBar style="dark" />
          <Pressable onPress={() => setRoute(null)}>
            <Text style={s.back}>‹ Mes parcours</Text>
          </Pressable>
          <Text style={s.title}>{route.name}</Text>
          <Text style={s.sub}>
            {route.km} km · {selected}/{route.pois.length} lieux retenus
          </Text>

          <Pressable style={[s.bigBtn, isActive && s.stopBtn]} onPress={toggleGuide}>
            <Text style={s.bigBtnText}>{isActive ? '■ Arrêter le guide' : '▶ Démarrer le guide'}</Text>
          </Pressable>
          {isActive && (
            <Text style={s.hint}>
              {mode === 'foreground'
                ? 'Guide actif — garde l’écran allumé.'
                : 'Guide actif — tu peux verrouiller le téléphone et lancer Strava.'}
            </Text>
          )}

          <FlatList
            data={route.pois}
            keyExtractor={(p) => p.id}
            ListEmptyComponent={<Text style={s.sub}>Aucun lieu historique trouvé sur ce tracé.</Text>}
            renderItem={({ item }) => (
              <View style={s.poi}>
                <View style={{ flex: 1 }}>
                  <Text style={s.poiTitle}>
                    km {item.km.toFixed(1)} · {item.title}
                  </Text>
                  {!!item.description && <Text style={s.poiDesc}>{item.description}</Text>}
                  <Text style={s.poiText} numberOfLines={3}>{item.text}</Text>
                  <Pressable onPress={() => { Speech.stop(); Speech.speak(speechFor(item), { language: 'fr-FR' }); }}>
                    <Text style={s.link}>🔊 Écouter</Text>
                  </Pressable>
                </View>
                <Switch value={item.selected} onValueChange={() => toggle(item.id)} />
              </View>
            )}
          />
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  // ───────────────────── Écran Accueil ─────────────────────
  return (
    <SafeAreaProvider>
      <SafeAreaView style={s.screen}>
        <StatusBar style="dark" />
        <Text style={s.title}>Fil d'Histoire</Text>
        <Text style={s.sub}>L'audioguide de tes sorties</Text>

        <Pressable style={s.bigBtn} onPress={importGpx} disabled={!!progress}>
          <Text style={s.bigBtnText}>{progress ? 'Préparation…' : '＋ Importer une trace GPX'}</Text>
        </Pressable>
        {progress && <Text style={s.hint}>{progress}</Text>}

        <FlatList
          data={routes}
          keyExtractor={(r) => r.id}
          ListEmptyComponent={<Text style={s.sub}>Exporte une route Strava en GPX puis importe-la ici.</Text>}
          renderItem={({ item }) => (
            <Pressable
              style={s.poi}
              onPress={async () => setRoute(await loadRoute(item.id))}
              onLongPress={() =>
                Alert.alert('Supprimer ?', item.name, [
                  { text: 'Annuler' },
                  { text: 'Supprimer', style: 'destructive', onPress: () => removeRoute(item.id) },
                ])
              }
            >
              <View style={{ flex: 1 }}>
                <Text style={s.poiTitle}>
                  {guiding === item.id ? '▶ ' : ''}{item.name}
                </Text>
                <Text style={s.poiDesc}>{item.km} km · {item.count} lieux</Text>
              </View>
            </Pressable>
          )}
        />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FAF7F2', paddingHorizontal: 18 },
  back: { color: '#8A5A2B', fontSize: 16, marginTop: 8 },
  title: { fontSize: 28, fontWeight: '700', color: '#2B2118', marginTop: 12 },
  sub: { fontSize: 15, color: '#6B5E52', marginTop: 4, marginBottom: 12 },
  bigBtn: { backgroundColor: '#8A5A2B', borderRadius: 14, padding: 16, alignItems: 'center', marginVertical: 8 },
  stopBtn: { backgroundColor: '#A33A2B' },
  bigBtnText: { color: 'white', fontSize: 17, fontWeight: '600' },
  hint: { color: '#6B5E52', fontSize: 14, textAlign: 'center', marginBottom: 8 },
  poi: {
    flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: 'white',
    borderRadius: 12, padding: 14, marginBottom: 10,
  },
  poiTitle: { fontSize: 16, fontWeight: '600', color: '#2B2118' },
  poiDesc: { fontSize: 13, color: '#8A7E72', marginTop: 2 },
  poiText: { fontSize: 14, color: '#43382E', marginTop: 6 },
  link: { color: '#8A5A2B', marginTop: 8, fontWeight: '600' },
});
