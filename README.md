# Fil d'Histoire — V1.1

## ▶️ [Lancer dans Snack](https://snack.expo.dev/?name=Fil%20d%27Histoire&platform=mydevice&dependencies=expo-location%2Cexpo-task-manager%2Cexpo-speech%2Cexpo-document-picker%2C%40react-native-async-storage%2Fasync-storage%2Creact-native-safe-area-context%2Cexpo-status-bar&files=%7B%22App.js%22%3A%7B%22type%22%3A%22CODE%22%2C%22url%22%3A%22https%3A%2F%2Fraw.githubusercontent.com%2Fhadrien78%2Ffil-histoire%2Fmain%2FApp.js%22%7D%2C%22src%2Fgeo.js%22%3A%7B%22type%22%3A%22CODE%22%2C%22url%22%3A%22https%3A%2F%2Fraw.githubusercontent.com%2Fhadrien78%2Ffil-histoire%2Fmain%2Fsrc%2Fgeo.js%22%7D%2C%22src%2Fgpx.js%22%3A%7B%22type%22%3A%22CODE%22%2C%22url%22%3A%22https%3A%2F%2Fraw.githubusercontent.com%2Fhadrien78%2Ffil-histoire%2Fmain%2Fsrc%2Fgpx.js%22%7D%2C%22src%2Fguide.js%22%3A%7B%22type%22%3A%22CODE%22%2C%22url%22%3A%22https%3A%2F%2Fraw.githubusercontent.com%2Fhadrien78%2Ffil-histoire%2Fmain%2Fsrc%2Fguide.js%22%7D%2C%22src%2Fstorage.js%22%3A%7B%22type%22%3A%22CODE%22%2C%22url%22%3A%22https%3A%2F%2Fraw.githubusercontent.com%2Fhadrien78%2Ffil-histoire%2Fmain%2Fsrc%2Fstorage.js%22%7D%2C%22src%2Fwikipedia.js%22%3A%7B%22type%22%3A%22CODE%22%2C%22url%22%3A%22https%3A%2F%2Fraw.githubusercontent.com%2Fhadrien78%2Ffil-histoire%2Fmain%2Fsrc%2Fwikipedia.js%22%7D%7D)

Ce lien charge les fichiers depuis ce dépôt GitHub et installe les modules tout seul.
Ensuite : onglet **My Device** → scanner le QR code avec l'iPhone (Expo Go).
Chaque nouvelle version poussée ici est prise en compte à la prochaine ouverture du lien.


Audioguide pour la course et la rando : tu prépares une trace, l'app trouve les lieux historiques
sur Wikipédia, puis pendant la sortie elle te les raconte dans les écouteurs au moment où
tu passes devant. Strava (ou ta montre) enregistre en parallèle, comme d'habitude.

## Comment ça marche

```
 Trace GPX (Strava)
      │  gpx.js        → liste de points {lat, lon}
      ▼
 Tous les 250 m        geo.js  → rééchantillonnage
      │
      ▼
 Wikipédia GeoSearch   wikipedia.js → articles à < 300 m
      │                → gardés si < 150 m de la trace, triés par km
      ▼                → filtrés (pas de communes, gares, routes…)
 Sauvegarde locale     storage.js → fonctionne hors réseau
      │
      ▼
 Pendant la sortie     guide.js → GPS du téléphone tous les 15 m (en fond)
                       → lieu à < 80 m ? → lecture vocale (fr-FR)
```

| Fichier | Rôle |
|---|---|
| `App.js` | Les 2 écrans : accueil (import, liste) et parcours (lieux, démarrer) |
| `src/gpx.js` | Lit un fichier GPX et en extrait les points |
| `src/geo.js` | Distances : haversine, km cumulés, distance d'un lieu à la trace |
| `src/wikipedia.js` | Recherche des lieux + résumés, nettoyage du texte pour la voix |
| `src/storage.js` | Enregistre les parcours sur le téléphone |
| `src/guide.js` | Tâche GPS en arrière-plan + déclenchement de la voix |
| `app.json` | Nom de l'app + autorisations (localisation "Toujours", audio en fond) |

Réglages faciles à modifier :
- `TRIGGER_RADIUS` (guide.js, 80 m) : à quelle distance l'app commence à parler
- `maxDistance` (wikipedia.js, 150 m) : jusqu'où un lieu est considéré "sur le parcours"
- `EXCLUDE` (wikipedia.js) : types de lieux à ignorer

## Installation (sur un ordinateur)

Prérequis : [Node.js](https://nodejs.org) LTS installé.

```bash
# 1. Créer un projet Expo vierge
npx create-expo-app@latest fil-histoire --template blank
cd fil-histoire

# 2. Copier dedans : App.js, app.json et le dossier src/ (remplacer les fichiers existants)

# 3. Installer les modules (expo install choisit les versions compatibles)
npx expo install expo-location expo-task-manager expo-speech expo-document-picker \
  @react-native-async-storage/async-storage react-native-safe-area-context
```

## Tester

### Étape 1 — Test rapide avec Expo Go (gratuit, 5 min)
1. Installe **Expo Go** sur ton téléphone (App Store / Play Store).
2. Sur l'ordinateur : `npx expo start`, puis scanne le QR code avec le téléphone.
3. Importe un GPX (Strava → route → ⋯ → Exporter GPX, puis envoie-le sur ton téléphone).
4. Vérifie la liste des lieux et appuie sur 🔊 **Écouter**.
5. "Démarrer le guide" fonctionne ici en **mode écran allumé** seulement (limite d'Expo Go).

### Étape 2 — Vraie app, écran verrouillé
Le GPS en arrière-plan exige une "development build" (ton app à toi, installée sur le téléphone) :
```bash
npm install -g eas-cli
eas login                      # compte Expo gratuit
eas build --profile development --platform android   # Android : gratuit
eas build --profile development --platform ios       # iPhone : compte Apple Developer requis
```
(Avec un Mac et Xcode, `npx expo run:ios` fonctionne aussi avec un compte Apple gratuit.)

## Points à vérifier sur le terrain
- **Voix écran verrouillé sur iPhone** : c'est le point le plus incertain, à tester en premier.
- **Mélange avec la musique** : la voix passe-t-elle par-dessus ? Baisse-t-elle le volume de la musique ?
- **Pertinence des lieux** : ajuster `EXCLUDE` et `maxDistance` selon ce que tu entends.

## Suite prévue
- **V2 — Connexion Strava** : choisir directement une route de ton compte. Il faut un petit serveur,
  car Strava exige un "secret client" qu'on ne peut pas mettre dans l'app.
- Carte avec la trace et les lieux.
- Sources en plus : Mérimée (monuments historiques), OpenStreetMap `historic=*`.
- Export GPX enrichi de waypoints, pour les alertes sur la montre.

⚠️ Règle Strava : leurs conditions interdisent d'utiliser les données de l'API Strava dans des modèles d'IA.
Les commentaires doivent donc venir de Wikipédia, sans faire passer la trace Strava dans une IA.
