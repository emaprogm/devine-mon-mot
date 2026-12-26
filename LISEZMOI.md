# Devine mon mot — version PC et Android

Version actuelle : **1.2.1**. État général du projet : voir `ETAT_DU_PROJET.md`. C'est une version de test, que tu installes toi-même.

## Ce qu'il faut faire, dans l'ordre

### A. Une seule fois : créer le projet Firebase
Suis `firebase\GUIDE_FIREBASE.md`, puis envoie-moi la configuration (ou colle-la toi-même dans `web\src\sync-config.ts`).
Sans cette étape, le jeu marche quand même contre le robot, mais **pas le duel avec un ami** ni la synchronisation.

### B. Une seule fois : installer les outils
1. Double-clique sur `1_INSTALLER_OUTILS.bat`.
2. Il installe Node.js, les outils de compilation Microsoft, Rust et Android Studio (gros téléchargements, compte une heure ou plus). Windows peut te demander d'autoriser chaque installation : réponds **Oui**.
3. S'il te demande d'ouvrir Android Studio pour installer un élément, suis les étapes qu'il affiche, puis relance le fichier.
4. Quand il écrit « TERMINE », **ferme la fenêtre et redémarre le PC**.

### C. Fabriquer l'appli Windows
1. Double-clique sur `2_CREER_WINDOWS.bat` (10 à 20 minutes la première fois).
2. À la fin, le dossier `livraisons\windows` s'ouvre : il contient `Devine mon mot_1.0.0_x64-setup.exe`.
3. Double-clique dessus pour installer le jeu. Si Windows affiche « Windows a protégé votre ordinateur », clique sur **Informations complémentaires** puis **Exécuter quand même** (l'appli n'est pas signée, c'est normal pour un test).

### D. Fabriquer l'appli Android
1. Double-clique sur `3_CREER_ANDROID.bat` (15 à 30 minutes la première fois).
2. À la fin, le dossier `livraisons\android` s'ouvre : il contient `DevineMonMot.apk`.

### E. Installer l'APK sur ton téléphone et celui de ton ami
1. Envoie `DevineMonMot.apk` sur le téléphone (câble USB, Google Drive, e-mail ou WhatsApp « Document »).
2. Sur le téléphone, ouvre le fichier. Android demande d'autoriser l'installation d'applis inconnues pour l'appli qui l'ouvre (Fichiers, Drive, WhatsApp…) : **Paramètres**, active **Autoriser cette source**, puis reviens et **Installer**.
3. Si Play Protect avertit que l'appli est inconnue : **Plus de détails** puis **Installer quand même**.

### E bis. Mettre l'APK sur la page de téléchargement
La page https://emaprogm.github.io/devine-mon-mot/ propose l'APK et le jeu dans le navigateur (pour les amis sur iPhone ou PC).
1. Ouvre https://github.com/emaprogm/devine-mon-mot/releases/new
2. **Choose a tag** : tape `v1.0.0` puis **Create new tag**. Titre : `Devine mon mot 1.0.0`.
3. Fais glisser `livraisons\android\DevineMonMot.apk` dans la zone « Attach binaries ». Garde exactement ce nom de fichier : c'est lui que le bouton de la page télécharge.
4. **Publish release**. Le bouton « Télécharger l'APK » de la page marche aussitôt.
À chaque nouvelle version : même chose avec `v1.0.1`, `v1.1.0`… Le bouton prend toujours la plus récente.

### F. Jouer ensemble
1. Chacun ouvre **Réglages** et crée son compte (e-mail et mot de passe).
2. L'un touche **Créer une partie** : un code de 4 lettres s'affiche.
3. L'autre touche **Rejoindre une partie** et tape ce code.
4. Le point en haut de l'écran montre l'état de la synchronisation : vert = synchronisé, orange = envoi en cours, cercle rouge = hors ligne (rien n'est perdu, l'envoi se fait au retour du réseau).

## ⚠ La clé de signature Android : à garder
Le premier `3_CREER_ANDROID.bat` crée le fichier `cles\devine-mon-mot-test.jks`.
**Copie le dossier `cles` sur une clé USB ou un Drive.** Toutes les versions suivantes de l'APK doivent être signées avec cette même clé : sinon, le téléphone refuse la mise à jour et il faut désinstaller le jeu (et ses données sur l'appareil) avant de réinstaller.
Mot de passe de cette clé de test : `devinemonmot-test`. Ce n'est pas une clé pour le Play Store.

## Mettre à jour plus tard
Avant de désinstaller ou de mettre à jour : **Réglages > Sauvegarde > Exporter**. Avec un compte, tes parties sont aussi en ligne et reviennent à la connexion.

## Si quelque chose ne marche pas
- Chaque .bat s'arrête à la première erreur, reste ouvert et montre les dernières lignes. Le journal complet est dans `livraisons\journal-1.txt`, `journal-2.txt` ou `journal-3.txt` : envoie-le-moi.
- Les .bat travaillent par un raccourci `C:\dmm-devine` qui mène à ce dossier (le vrai chemin contient des espaces, que les outils Android supportent mal). Ce raccourci se crée tout seul ; si tu déplaces le dossier, supprime `C:\dmm-devine` et relance.
- « node n'est pas reconnu » ou « cargo n'est pas reconnu » : redémarre le PC après `1_INSTALLER_OUTILS.bat`.
- Essayer le jeu sans rien installer : `ESSAYER_DANS_LE_NAVIGATEUR.bat` (il faut Node.js).

## Où sont les choses
- `web/` : le jeu (écrans, styles, données, synchro, duel). `app/` : l'enveloppe Windows et Android (Tauri). `firebase/` : règles de sécurité, tests et guide.
- `icones/` : l'icône source. `figma/` : variables, captures de la maquette et comparaisons. `captures/en-ligne/` : écrans du compte, du duel et de l'administration.
- `livraisons/` : appli fabriquée et journaux. `REPRISE.md` : pour reprendre le travail. `VERSIONS.md` : ce que chaque version apporte.

Le projet d'origine (`devine-mon-mot`) n'est pas modifié.
