# Reprendre le travail

## Règles du projet
- Le projet d'origine `devine-mon-mot` est gelé : on le lit, on copie, on ne le modifie jamais. Le fichier Figma est lu seulement.
- La maquette Figma fait foi pour l'apparence. Tout écart est listé dans `figma/CORRESPONDANCE.md`.
- Les textes pour la personne sont en français simple.

## Ce qui a été copié de l'original (sans changement)
- `web/src/core/shared/` ← `shared/src` (règles du jeu, robot, protocole).
- `web/src/core/dict/` ← `dict/src`, et `web/public/dict.fr.json` ← `dict/data` (dictionnaire Grammalecte, licence dans `NOTICE-grammalecte.txt`).
- `web/src/state.ts`, `i18n.ts`, `i18n/fr.json`, `robot.worker.ts`, `sound.ts`, `dom.ts` ← `web/client/src`.
- `web/src/robot-session.ts` ← début de `web/client/src/session.ts` (partie contre le robot ; la partie réseau Wi‑Fi n'est pas reprise).
- `web/tests/origine/` ← tests de l'original, chemins d'import adaptés.

## Commandes (dans `web/`)
- `npm install` (le fichier `.npmrc` contient `legacy-peer-deps=true`, nécessaire).
- `npm run dev` : version de travail ; `npm run build` : vérification des types + construction dans `dist/`.
- `npm test` : 86 tests (62 de l'original, 9 données et sauvegarde, 5 logique du duel, 10 cœurs de mensonge).
- `node scripts/captures-coeurs.mjs <dossier>` : captures des écrans des cœurs (4 styles, clair et sombre, téléphone et PC).
- `npx vite build --mode emulateur --outDir dist-emu` : version branchée aux émulateurs Firebase (servie par `npx vite preview --outDir dist-emu --port 4174`).
- `node scripts/parcours.mjs` : parcours complet dans Chromium (serveur d'aperçu lancé sur 4173).
- `node scripts/captures.mjs <dossier> 360,412,1280 light,dark papier,bois,plat,pate` : captures et détection de débordement.
- `python3 scripts/tokens.py` : régénère `src/styles/tokens.css` depuis `figma/variables.json`.

## Organisation du code
- `src/main.ts` : navigation (historique du navigateur, donc bouton retour Android), un écran = une fonction.
- `src/ui.ts` : composants de la maquette. `src/styles/app.css` : leur apparence ; téléphone par défaut, PC à partir de 900 px.
- `src/data/store.ts` : fiches (id, createdAt, updatedAt, deleted, format), stockage par compte (`dmm.v1.<compte>.fiches`), export/import, statistiques.
- `src/sync-config.ts` : configuration Firebase. Vide (`null`) : l'appli reste locale et Firebase n'est même pas chargé.
- `src/sync/cloud.ts` : compte, synchro des fiches (`users/{uid}/fiches`, la plus récente gagne), profil public `users/{uid}` (nom, dernière visite, plateforme, version, compteurs), rapport d'erreurs. Le nom de l'appli Firebase est fixe, sinon la connexion n'est pas retenue.
- `src/sync/admin.ts` : chiffres de l'espace Administration (compteurs, ne lit jamais les fiches).
- `src/duel/logic.ts` (pur) et `src/duel/session.ts` : duel sans serveur de jeu. Chacun ne connaît que son mot, répond aux coups de l'autre, publie l'empreinte SHA-256 de son mot au début et le révèle à la fin ; l'autre appli vérifie tout (triche → bandeau sur l'écran de fin, partie non comptée).
- `app/` : Tauri 2. `scripts/android-signature.mjs` ajoute la signature de test au projet Android généré.

## Firebase (dans `firebase/`)
- Émulateurs : Java 21+ nécessaire. `npm test` = règles (5), deux appareils (5), administration (1).
- `node ../web/scripts/parcours-firebase.mjs` (dans `npx firebase emulators:exec`) : 21 vérifications dans 3 navigateurs (compte, duel, revanche, abandon, synchro, déconnexion, administration).
- `node ../web/scripts/captures-en-ligne.mjs <dossier>` : captures des écrans en ligne.

## Décisions prises (étape 0)
- Identifiant de l'appli : `fr.devinemonmot.app` (définitif).
- Firebase : nouveau projet, offre gratuite Spark, emplacement de la base `europe-west9` (Paris, à confirmer, définitif une fois choisi).
- Duel : par Firebase au lieu du Wi‑Fi ; anti‑triche par empreinte du mot donnée au début et vérifiée à la fin.
- Scan du QR par la caméra : reporté ; le code de 4 lettres se tape.

## Défauts vus dans l'original (notés, pas corrigés)
- Aucun défaut de code relevé. Dans le dossier d'origine sur le PC, `git status` montre `.github/workflows/ci.yml` supprimé : c'était déjà le cas avant ce travail, rien n'a été touché.

## Cœurs de mensonge (1.1)
- Moteur (`core/shared/game.ts`, option `coeurs`) : `guessLetter` envoie `letterAsked` au propriétaire tant qu'il a des cœurs, puis `answerLetter(lie)` résout. Seul mensonge possible : « non » à une lettre présente. Messages ajoutés au protocole : `coeurs`, `letterAsked`, `waitingAnswer`, `mensonges`, `answerLetter` (les messages d'origine ne changent pas).
- Robot : `botWantsToLie`, `reaskLetter`, `chooseBotMoveWithLies` dans `bot.ts`.
- Duel : `GameDoc.coeurs`, `liesOf`, `verify(…, coeurs)` dans `duel/logic.ts`. Les règles Firestore n'ont pas changé.
- Ambiance : `src/ambiance.ts` (voix par la synthèse vocale de l'appareil ; dans l'appli Android, la WebView n'en a pas : la voix du téléphone est branchée par `app/android/VoixAndroid.kt` et `app/scripts/android-voix.mjs`, exposée à la page sous `window.VoixAndroid`).

## Version 1.2 : options de partie, langues, temps, avatars
- Dictionnaires : `web/public/dict.fr.json`, `dict.en.json`, `dict.es.json`, fabriqués par `outils/dicos/construire.py` (Hunspell + fréquences wordfreq). Chaque mot a une 3e valeur : fréquence Zipf × 10. Le français a la liste `anglicismes` (mots aussi anglais, de graphie anglaise, plus fréquents en anglais) : c'est une estimation, pas une liste parfaite.
- `Dictionary.pick(n, nombre, { niveau, pur })` : simples ≥ 38, standards 26–41, compliqués 1–27 (élargi s'il y a trop peu de mots). `validate(..., { pur })` refuse un anglicisme (code `anglicism`).
- Duel : `GameDoc.options = { langue, niveau, delai }`, `PlayerDoc.avatar` (emoji ou JPEG ≤ 16 Ko). Celui qui rejoint lit la partie (`readDuel`) et charge le bon dictionnaire avant d'entrer.
- Temps écoulé : message client `pass`, message hôte `timeout`. En duel, c'est un coup « mot » d'une seule lettre (`PASSE = 'Z'`), ce qui passe les règles de sécurité sans les changer. Le compte à rebours est tenu par l'appli du joueur concerné.
- Cœurs : la question est posée même sans cœur (`letterAsked` avec `coeurs: 0`).

## État : version 1.2.2 (vue d’ensemble : ETAT_DU_PROJET.md)
Fabrication : le .exe et l’APK sont fabriqués par GitHub Actions (`applis.yml`) depuis la 1.1.0 et publiés dans Releases. Non vérifié : la 1.2 sur de vrais téléphones, l’export de sauvegarde sur Android.
Pistes : scan du QR par la caméra ; notifications quand l'ami a joué ; signature pour le Play Store.
