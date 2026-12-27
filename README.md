# Go Ride

Appli Android personnelle pour partir à moto, en voiture ou en van. Elle prévient les proches par SMS au départ, partage le trajet en direct avec les amis, suit l'entretien de chaque véhicule et ouvre Waze ou Google Maps pour la navigation.

## Organisation du dépôt

```
app/                      Projet Android (Gradle)
  src/main/java/…         Coquille native en Java
  src/main/assets/www/    Interface (HTML + CSS + JavaScript, sans framework)
docs/                     Page GitHub Pages (accueil + ancienne page de suivi)
firebase/                 Règles de sécurité de la base (à recopier dans la console Firebase)
.github/workflows/        Fabrication et publication de l'APK
```

### Partie native (Java, `fr.gomoto.app`)

| Fichier | Rôle |
|---|---|
| `MainActivity` | Affiche l'interface dans une WebView, servie localement par `WebViewAssetLoader` (`https://appassets.androidplatform.net/assets/www/`). Gère les liens entrants (`geo:`, Google Maps, partage) et la surveillance du démarrage. |
| `Bridge` | Fonctions Android appelables depuis le JavaScript (objet `Native`) : stockage, GPS, SMS, notifications, mise à jour, etc. |
| `LiveService` | Service au premier plan qui envoie la position à Firebase pendant un trajet partagé. |
| `TripAlarmReceiver` | Alerte SMS aux proches si l'arrivée n'est pas confirmée à temps. |
| `MediaHelper`, `MediaListener` | Titre de la musique en cours et commandes lecture / pause. |
| `UpdateReceiver` | Retour de l'installateur Android après une mise à jour. |

### Interface (`app/src/main/assets/www`)

Scripts classiques (pas de bundler), chargés dans l'ordre par `index.html`. Ils partagent la portée globale.

| Fichier | Rôle |
|---|---|
| `js/core.js` | État `S`, valeurs par défaut `DEF`, sauvegarde, utilitaires (`esc`, `toast`…) |
| `js/native.js` | Accès à `Native`, avec un repli navigateur pour les tests |
| `js/vues.js` | Écrans principaux (`VIEWS`) |
| `js/actions.js` | Réactions aux boutons (`ACT`, attribut `data-a`) |
| `js/social.js` | Partie en ligne : compte Firebase, amis, carte, trajet en direct, prêt de véhicules |
| autres `js/*.js` | Un fichier par thème (garage, véhicules, profil, trajet, météo…), décrit en tête de fichier |
| `vendor/` | Copies figées de Firebase, Leaflet et model-viewer (voir `vendor/README.md`) |

## Sécurité

- **Aucun code téléchargé** : les bibliothèques sont embarquées dans l'APK (`vendor/`).
- **Données des amis** : nettoyées à la réception (`cleanUser`, `cleanLive` dans `social.js`), puis toujours échappées avec `esc()` avant affichage.
- **WebView** : pas d'accès aux fichiers. Seuls certains types de liens peuvent ouvrir une autre appli (`SAFE_SCHEMES`).
- **Mise à jour** : seuls les APK publiés sur ce dépôt GitHub sont acceptés, et uniquement pour le paquet `fr.gomoto.app`.
- **Firebase** : chaque utilisateur ne lit et n'écrit que ses propres données. Son profil (prénom, véhicules) et sa position en direct ne sont lisibles que par ses amis. Un lien de suivi ne donne accès qu'à son trajet.
- **Données personnelles** : infos santé gardées sur le téléphone sauf option, suppression réelle du compte (Firebase + appareil), tracé effacé des liens de suivi en fin de trajet, page Confidentialité dans le Menu.
- **Version publiée** : compilée en *release*, donc non déboguable, et sans sauvegarde système (`allowBackup=false`).
- La clé de signature et son mot de passe sont des secrets GitHub (`GOMOTO_KEYSTORE`, `GOMOTO_KS_PASS`). Ils ne sont jamais dans le dépôt.

La clé d'API Firebase présente dans `social.js` est publique par conception. La protection repose sur les règles de la base de données.

## Fabriquer l'APK

Chaque envoi sur `main` déclenche `.github/workflows/build.yml`, qui compile en *release* et signe l'APK. Il le publie ensuite comme version `build-N` (`versionCode = N`). L'appli détecte la nouvelle version et propose de l'installer.

## Vérifier le code

```
npm install
npx playwright install chromium
npm run verifier      # ESLint + Prettier + tests
```

Les tests (`tests/*.test.js`) ouvrent l'appli dans Chromium, sans réseau, avec un faux Firebase :

| Test | Ce qu'il vérifie |
|---|---|
| `ecrans` | chaque écran et chaque étape du profil s'affichent sans erreur |
| `securite` | un ami malveillant ne peut pas injecter de code (noms, vitesse, liens…) |
| `trajets` | toucher la carte, étapes, balade libre, départ sans véhicule |
| `donnees` | santé gardée sur le téléphone, lien de suivi vidé, suppression complète du compte, alerte batterie |

GitHub lance ces vérifications avant chaque fabrication : si l'une échoue, l'APK n'est pas publié.
