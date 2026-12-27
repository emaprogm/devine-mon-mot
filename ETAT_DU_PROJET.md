# Devine mon mot : état du projet (document de référence)

> **À lire en premier**, par une personne ou par n'importe quel outil (Claude, ChatGPT, Cursor, VS Code, Android Studio…).
> Ce fichier dit ce qu'est le projet, où tout se trouve, où on s'est arrêté et ce qui vient ensuite.
> Mis à jour le 27/12/2026, à la **version 1.3.0**.

---

## 1. Le projet en bref

- **Le jeu.** Deux joueurs choisissent chacun un mot secret de 4 à 10 lettres. À tour de rôle, chacun demande une lettre ou propose le mot entier. Le premier qui trouve le mot de l'autre gagne.
- **La touche à part : les cœurs de mensonge.** Chaque joueur peut mentir 1 à 3 fois en répondant « non » alors que la lettre est dans son mot. Une lettre ratée peut être redemandée pour démasquer un menteur.
- **Où on joue :**
  - contre le robot (3 niveaux), sans Internet ;
  - en duel avec un ami à distance, avec un compte et Internet, grâce à un code de 4 lettres ou un QR code.
- **Sur quoi :**
  - une appli Android (APK) ;
  - une appli Windows (.exe) ;
  - le navigateur, pour les amis sur iPhone, Mac ou PC sans installation.
- **Langue de l'interface :** français. Les mots du jeu peuvent être en français, en 100 % français, en anglais ou en espagnol.

| Quoi | Où |
|---|---|
| Page de téléchargement | https://emaprogm.github.io/devine-mon-mot/ |
| Jeu dans le navigateur | https://emaprogm.github.io/devine-mon-mot/jeu/ |
| Code source (dépôt public) | https://github.com/emaprogm/devine-mon-mot (branche `main`) |
| Dernières applis fabriquées | https://github.com/emaprogm/devine-mon-mot/releases/latest |
| Base de données et comptes | Firebase, projet `devine-mon-mot-app` (console : https://console.firebase.google.com) |
| Dossier sur le PC | `C:\Users\miche\Downloads\PROJET\APP - DEVINE MON MOT\devine-mon-mot-app-pc-android` |

---

## 2. Règles du projet (à respecter par tout outil qui reprend)

1. **Le projet d'origine est gelé.** Le dossier `...\APP - DEVINE MON MOT\devine-mon-mot` est en lecture seule : on n'y modifie, ne déplace et ne supprime rien. Tout le travail se fait dans `devine-mon-mot-app-pc-android`.
2. **La maquette Figma fait foi pour l'apparence.** Le fichier Figma n'est jamais modifié. Chaque écran créé sans maquette est listé dans `figma/CORRESPONDANCE.md`.
3. **Sécurité :**
   - la configuration web de Firebase (`web/src/sync-config.ts`) n'est pas un secret ;
   - aucune vraie clé secrète (paiement, IA, compte de service) ne doit entrer dans l'appli ;
   - chaque compte ne voit et ne modifie que ses propres données (`firebase/firestore.rules`).
4. **Textes pour les joueurs :** en français simple.
5. **Honnêteté :** ne jamais écrire « ça marche » pour une chose non vérifiée.
6. **Chaque nouveauté reste réglable** dans les Réglages (on peut la couper).
7. **On n'interrompt la personne** que pour une action qu'elle seule peut faire, ou pour un choix impossible à annuler.

---

## 3. Où on s'est arrêté

**Version 1.3.0, publiée le 27/12/2026.**

Ce qui s'est passé depuis la 1.2.1, retours de tests réels à l'appui (détails dans `VERSIONS.md`, demandes dans `HISTORIQUE_DES_DEMANDES.md`) :
- 1.2.2 : musique plus forte, « À toi de jouer » dit à voix haute ;
- 1.2.3 : sons et clics plus forts, réglage du volume (Doux, Normal, Fort) ;
- 1.2.4 : la voix du téléphone ne marchait pas dans l'appli Android, elle est remplacée par 44 phrases enregistrées (`web/public/voix`) ;
- 1.3.0 : sens des mots (Wiktionnaire), option « voix des mensonges » avec avertissement, essais limités pour proposer le mot entier.
- L'APK et le .exe sont sur la page de téléchargement et dans `livraisons\android` et `livraisons\windows`.
- Un premier test réel à deux a eu lieu avec la 1.1. Ses retours ont donné la 1.2.
- La personne teste la 1.3.0 sur son téléphone. **Son retour est attendu** : voix audibles ou non, prononciation des lettres, volume, nombre d'essais.

**En attente d'une décision de la personne :**
- Faut-il une nouvelle maquette Figma « simplifiée » à côté de l'ancienne ?
- Le nombre d'essais (2, 3 ou 4 selon la longueur) a été choisi par défaut : à confirmer après le test.

**Points à surveiller au prochain test :**
- Si les voix ne s'entendent toujours pas, chercher pourquoi le son Web Audio est muet dans l'appli Android (la musique et les sons passent par le même chemin).

---

## 4. Ce qui existe et marche

| Domaine | Contenu | Vérifié |
|---|---|---|
| Partie contre le robot | 3 niveaux, le robot ment aussi et sait redemander | ✅ tests et parcours navigateur |
| Duel en ligne | Code de 4 lettres ou QR, revanche, abandon, ami qui disparaît, reprise d'une partie | ✅ émulateurs, 2 appareils simulés ; ✅ test réel à deux (1.1) |
| Anti-triche | Empreinte SHA-256 du mot au début, vérifiée à la fin avec chaque réponse | ✅ tests |
| Cœurs de mensonge | 1 cœur (4–5 lettres), 2 (6), 3 (7 et plus). Question toujours posée, même sans cœur (suspense). Compteur de mensonges. Mensonges dévoilés à la fin | ✅ tests |
| Options de partie | Langue des mots (français, 100 % français, anglais, espagnol), niveau des mots (simples, standards, compliqués), temps de réflexion (sans limite, 1 ou 2 min) | ✅ tests, duel en anglais simulé |
| Comptes | E-mail et mot de passe, écran « Mon compte » à part, synchronisation PC ↔ téléphone | ✅ émulateurs |
| Avatars | 24 emojis ou photo (réduite à 128 px), visible par l'adversaire en duel | ✅ parcours navigateur |
| Ambiance | Musique de fond générée, sons du jeu, sons des boutons, volume Doux/Normal/Fort, 44 voix enregistrées (« À toi de jouer », « Ton adversaire a joué », question pour chaque lettre…), annonces animées, « ça devient chaud » | ✅ navigateur (niveaux mesurés) ; ⚠️ écoute non vérifiée par moi, vrai téléphone à tester |
| Voix des mensonges | Option de création (désactivée par défaut) : la voix dit aussi tes mensonges ; avertissement « ton adversaire n'est pas dans la même pièce » | ✅ navigateur |
| Essais limités | Option de création (activée) : 2 essais pour le mot entier (4–5 lettres), 3 (6), 4 (7 et plus), puis lettres seulement ; le robot suit la règle ; dépassement en duel = triche | ✅ tests et navigateur |
| Sens des mots | Fin de partie : sens des deux mots. Choix du mot : bouton « 📖 Voir le sens ». Source : Wiktionnaire (Internet), sections Français, Anglais ou Espagnol | ✅ lecture vérifiée sur les vraies pages ; ✅ navigateur |
| Apparence | 4 styles (Papier, Bois, Plat, Pâte à modeler) × clair, sombre ou automatique ; un écran par réglage | ✅ 144 captures + 180 captures téléphones, sans débordement |
| Administration | Connectés, actifs, comptes, duels, abandons, appareils, versions, problèmes signalés | ✅ émulateurs |
| Sauvegarde | Export et import en .json, copie de sécurité automatique | ✅ parcours |
| Fabrication des applis | GitHub Actions fabrique le .exe et l'APK signé, puis les publie | ✅ versions 1.1.0 à 1.3.0 |

**Chiffres des tests :**
- 99 tests du jeu ;
- 13 tests Firebase sur émulateurs ;
- un parcours navigateur de 23 étapes ;
- une évaluation du design sur 3 téléphones simulés ;
- `scripts/audio.mjs` (musique, volume, voix) et `scripts/v13.mjs` (15 contrôles de la 1.3).

**Pas encore vérifié :**
- les versions 1.2.2 à 1.3.0 sur un vrai téléphone (son, voix, sens des mots) ;
- la prononciation des voix enregistrées (je ne peux pas écouter) ;
- le duel 1.3 entre deux vrais appareils (essais limités en ligne) ;
- l'installation du .exe sur un autre PC ;
- l'export de sauvegarde dans l'appli Android.

---

## 5. Comment c'est construit

**Technologies :**
- Le jeu : TypeScript sans framework, avec Vite 8 et Vitest 5.
- Les applis : Tauri 2 enveloppe la même page web, pour Windows (installateur NSIS) et Android (APK). Identifiant de l'appli : `fr.devinemonmot.app` (définitif).
- En ligne : Firebase (Authentication et Firestore, offre gratuite Spark).
- La page de téléchargement : GitHub Pages.

```
devine-mon-mot-app-pc-android/
├── ETAT_DU_PROJET.md      ← ce fichier
├── FEUILLE_DE_ROUTE.md    ← plan de la V1 à la V10
├── VERSIONS.md            ← ce que contient chaque version (avec auto-évaluations)
├── REPRISE.md             ← détails techniques pour un développeur
├── LISEZMOI.md            ← installer, fabriquer, jouer (pour la personne)
├── web/                   ← le jeu (une seule base pour les 3 plateformes)
│   ├── src/main.ts        ← tous les écrans (un écran = une fonction) et la navigation
│   ├── src/ui.ts          ← composants de la maquette
│   ├── src/state.ts       ← état de la partie à l'écran
│   ├── src/core/shared/   ← règles du jeu, robot, protocole (copiés de l'original puis enrichis)
│   ├── src/core/dict/     ← dictionnaire : validation, niveaux, anglicismes
│   ├── src/duel/          ← duel en ligne par Firestore (logic.ts est pur et testé)
│   ├── src/sync/          ← compte, synchronisation, administration
│   ├── src/ambiance.ts    ← musique, sons, volume, voix enregistrées
│   ├── src/definitions.ts ← sens des mots (Wiktionnaire)
│   ├── public/voix/       ← 44 voix .mp3 et leur licence (NOTICE.txt)
│   ├── src/data/store.ts  ← données locales (« fiches »), réglages, profil
│   ├── public/dict.*.json ← dictionnaires français, anglais, espagnol
│   ├── tests/             ← tests Vitest
│   └── scripts/           ← parcours navigateur, captures, évaluation du design
├── app/                   ← enveloppe Tauri (Windows et Android)
├── firebase/              ← règles de sécurité, tests sur émulateurs, guide
├── site/                  ← page de téléchargement
├── figma/                 ← jetons de la maquette et correspondance écran par écran
├── outils/dicos/          ← fabrication des dictionnaires (Python + wordfreq)
├── outils/voix/           ← fabrication des voix (Python + Piper) et textes des phrases
├── captures/              ← captures d'écran de chaque version et de l'évaluation du design
├── archives/              ← copies des anciens fichiers (projet d'origine, design, PDF, prompts, images envoyées)
├── HISTORIQUE_DES_DEMANDES.md ← toutes les demandes et décisions, dans l'ordre
├── .github/workflows/     ← page.yml (page web) et applis.yml (APK et .exe)
├── cles/                  ← clé de signature Android (NE PAS PERDRE, jamais sur GitHub)
└── livraisons/            ← APK, .exe et archives des versions
```

**Les dictionnaires :**
- Français : Grammalecte (MPL-2.0). Anglais : SCOWL. Espagnol : RLA-ES.
- Chaque mot porte sa fréquence d'usage (wordfreq, CC BY-SA 4.0). Elle sert à choisir les mots simples, standards ou compliqués.
- La liste des « anglicismes » qui sert au mode 100 % français est une estimation automatique, pas une liste parfaite.

---

## 6. Les choses sensibles

- **Clé de signature Android :** `cles\devine-mon-mot-test.jks` (alias `devinemonmot`, mot de passe `devinemonmot-test`).
  - Toutes les futures APK doivent être signées avec elle. Sinon, les joueurs doivent désinstaller l'appli et perdent leurs données locales.
  - Garde-en une copie hors du PC.
  - Elle est aussi enregistrée dans GitHub, comme secret `ANDROID_KEYSTORE_B64`.
- **Firebase :**
  - les règles en service doivent être celles de `firebase/firestore.rules` ;
  - les versions 1.2 et 1.3 n'ont rien changé aux règles (rien à redéployer) ;
  - le domaine `emaprogm.github.io` doit rester dans les domaines autorisés de l'authentification.
- **Administrateur :** un compte devient administrateur quand on crée à la main un document `admins/{uid}` dans la console Firestore.

---

## 7. Comment reprendre le travail

**Fabriquer une nouvelle version (le plus simple, sans rien installer) :**
1. Changer le numéro de version à 3 endroits :
   - `web/src/main.ts` (`VERSION`) ;
   - `app/src-tauri/tauri.conf.json` ;
   - `app/src-tauri/Cargo.toml`.
2. Envoyer le code sur GitHub, branche `main`. La page web se met à jour toute seule.
3. Dans GitHub, onglet **Actions** : lancer **Applis Windows et Android** (bouton « Run workflow »). Les applis arrivent dans **Releases**, et le bouton de la page prend la plus récente.

**Sur le PC, sans GitHub :** `1_INSTALLER_OUTILS.bat`, puis `2_CREER_WINDOWS.bat` et `3_CREER_ANDROID.bat` (voir `LISEZMOI.md`).

**Commandes de développeur, dans `web/` :**
- `npm install` ;
- `npm run dev` : essai du jeu ;
- `npm test` : tests ;
- `npm run build` : construction ;
- avec l'aperçu lancé (`npx vite preview --port 4173`) :
  - `node scripts/parcours.mjs` : parcours navigateur ;
  - `node scripts/eval-design.mjs` : évaluation du design sur téléphones ;
  - `node scripts/audio.mjs` : musique, volume et voix ;
  - `node scripts/v13.mjs` : options et sens des mots de la 1.3.

**Refaire ou ajouter une voix :** écrire la phrase dans `outils/voix/phrases.json`, télécharger la voix Piper `voice-fr-siwis-medium.tar.gz` (https://github.com/rhasspy/piper/releases/tag/v0.0.2), `pip install piper-tts`, puis `python3 outils/voix/fabriquer.py <chemin>/fr-siwis-medium.onnx` (ffmpeg nécessaire). Ajouter la clé dans le type `Phrase` de `src/ambiance.ts`.

**Tests Firebase, dans `firebase/` :** `npm test` (il faut Java 21 ou plus pour les émulateurs).

**Phrase à donner à un nouvel outil :**
> « Lis `ETAT_DU_PROJET.md`, puis `REPRISE.md` et `FEUILLE_DE_ROUTE.md`. Respecte les règles de la section 2. Continue à partir de la section 3. Après chaque version : tests, auto-évaluation dans `VERSIONS.md`, mise à jour de ce fichier. »

---

## 8. Perspectives (résumé de `FEUILLE_DE_ROUTE.md`)

| Version | Objectif |
|---|---|
| **V2** (prochaine) | Son : vraie musique libre de droits, volumes séparés, voix plus naturelle si besoin |
| V3 | Accueil des nouveaux : tutoriel, partie guidée, maquette simplifiée, thème blanc / noir, filtre de mots gênants |
| V4 | Amis : liste d'amis, invitation en un clic, lien WhatsApp, historique |
| V5 | Notifications « à toi de jouer », parties lentes sur une journée |
| V6 | Progression : niveaux, badges, défi du jour |
| V7 | Classements et tournois |
| V8 | Nouveaux modes : équipes, thèmes, chrono, voix, autres langues |
| V9 | Communauté : chat rapide, modération, Google Play |
| V10 | iPhone, accessibilité complète, statistiques, financement léger |

**Limites connues :**
- La voix ne dit pas le prénom de l'adversaire (phrases enregistrées), et ne parle qu'en français.
- Le sens des mots demande Internet ; quelques mots rares n'ont pas de page dans le Wiktionnaire.
- Les essais limités en duel sont contrôlés par l'appli de chaque joueur (pas par les règles Firebase) ; un dépassement est signalé à la fin comme triche.
- Le compte à rebours est tenu par l'appli du joueur : s'il ferme l'appli, c'est le délai de déconnexion qui joue.
- Quelques mots gênants peuvent sortir dans les mots « simples ».
- L'appli Windows n'est pas signée : Windows affiche un avertissement à l'installation.
