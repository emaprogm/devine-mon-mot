# Versions

## 0.1.0 — 25/12/2026 — interface et données sur l'appareil
- Tous les écrans de la maquette Figma, en version téléphone (moins de 900 px de large) et PC (900 px et plus).
- 4 styles (Papier et encre, Imprimerie bois, Plat minimaliste, Pâte à modeler), chacun en clair et sombre, plus le mode automatique qui suit l'appareil.
- Partie complète contre le robot (règles, robot et dictionnaire repris de l'original sans changement).
- Profil avec statistiques calculées à partir des parties.
- Données rangées en fiches prêtes pour la synchronisation (identifiant, dates, marque « supprimé », version du format).
- Sauvegarde : export et import d'un fichier .json, avec copie de sécurité automatique avant chaque import.
- Bouton retour : revient à l'écran précédent ; pendant une partie, il demande confirmation.
- Clavier physique sur PC.
- Pas encore : duel en ligne, compte, synchronisation (0.3) ; application installable .exe / .apk (0.2).

## 0.2.0 — 25/12/2026 — appli Windows et Android
- Enveloppe Tauri 2 (identifiant `fr.devinemonmot.app`), installateur Windows en français, APK Android signé avec une clé de test fixe.
- Icônes dans toutes les tailles à partir du logo Figma.
- `1_INSTALLER_OUTILS.bat`, `2_CREER_WINDOWS.bat`, `3_CREER_ANDROID.bat`, avec journal et arrêt à la première erreur.
- Export de sauvegarde par la fenêtre « Enregistrer sous » dans l'appli.

## 0.3.0 — 25/12/2026 — compte, synchronisation, duel en ligne
- Compte par e-mail et mot de passe dans Réglages ; point de synchronisation toujours visible.
- Première connexion : copie de sécurité, puis fusion des données de l'appareil avec le compte.
- Hors ligne : on joue normalement, l'envoi se fait au retour du réseau.
- Déconnexion : rien n'est effacé ; deux comptes sur un même appareil ne se mélangent pas.
- Duel avec un ami par code de 4 lettres, revanche, abandon, ami disparu ; contrôle anti-triche.
- Règles de sécurité : chaque compte ne voit et ne modifie que ses données.

## 1.0.0 — 25/12/2026 — administration, tests et guide
- Espace Administration : connectés maintenant, actifs du jour et de la semaine, comptes, nouveaux, parties, duels en cours, en attente, terminés, abandons, durée moyenne, appareils, versions, derniers problèmes signalés, rappel des limites gratuites.
- Reprise d'une partie en ligne depuis l'accueil.
- Guide Firebase pas à pas, LISEZMOI d'installation.
- Tests : 76 (jeu), 11 (Firebase), parcours en ligne à 3 navigateurs, captures 360 / 412 / PC en clair et sombre.

## 1.1.0 — 26/12/2026 — cœurs de mensonge, voix et ambiance
- Cœurs de mensonge (option, activée par défaut, contre le robot et en duel) : 1 cœur pour 4–5 lettres, 2 pour 6, 3 pour 7 et plus. Quand l'autre demande une lettre, c'est toi qui réponds ; dire « non » alors que la lettre y est coûte un cœur. Sans cœur, la réponse est automatique et vraie.
- Une lettre ratée peut être redemandée (touche « ? ») : si elle apparaît, le menteur est démasqué. Tous les mensonges sont dévoilés sur l'écran de fin.
- Le robot ment aussi (plus souvent en Difficile) et sait redemander une lettre quand plus rien ne colle.
- En duel, l'anti-triche accepte les mensonges permis (dans la limite des cœurs) et refuse tout le reste.
- Annonces animées avec emoji : lettre trouvée, mensonge réussi, mensonge démasqué, « Ça devient chaud ! » quand l'autre est tout près de ton mot.
- Voix (synthèse vocale de l'appareil) : « Robot demande s'il y a un A dans ton mot », « Il répond non », « Bien joué… ». Réglage Voix.
- Musique de fond douce, générée sur place, qui accélère quand ça chauffe. Réglage Musique de fond.
- Nouveaux bruitages ; vibration à la question sur Android. Animations coupées si l'appareil demande moins de mouvement.
- Règles : nouvelle partie « Les cœurs de mensonge ».
- Le QR d'une partie ouvre la version web directement sur « Rejoindre », code rempli.

## 1.2.0 — 26/12/2026 — après le premier test à deux
Auto-évaluation du test (ce qui n'allait pas → ce qui a changé) :
- On ne voyait pas combien de fois on avait menti → sous ton mot : « Tu as menti 1 fois : il te reste 1 mensonge », et la même ligne dans la fenêtre de question.
- Sans cœur, la réponse partait toute seule, donc l'autre devinait qu'il n'y avait plus de cœur → la question est maintenant **toujours** posée. Sans cœur, seul le bouton de vérité reste, avec « Tu as déjà menti 2 fois. Tu n'as plus de cœur ». L'autre voit toujours « X réfléchit… » : le suspense reste. Même règle contre le robot et en duel ; l'appli refuse elle-même un mensonge sans cœur (pas de fausse alerte de triche).
- La musique ne se lançait pas sur téléphone (le son n'est permis qu'après un toucher) → l'audio se réveille au premier toucher, la musique démarre alors. Bouton 🎵 pendant la partie pour la couper ou la remettre.
- Pas de son sur les boutons → « Sons des boutons » (activé par défaut) : petit clic sur chaque bouton, son de touche sur le clavier du jeu, tic-tac les 5 dernières secondes.
- Tout était mélangé dans Réglages → un menu, puis un écran par sujet : Clair ou sombre, Style du jeu, Sons musique et voix, Difficulté du robot, Compte, Mon avatar, Sauvegarde, Règles, À propos.
- La connexion était cachée dans Réglages → écran « Mon compte » à part ; l'accueil invite à se connecter ; « Créer » ou « Rejoindre » sans compte passe par la connexion puis revient au duel.
- Les mots proposés allaient dans tous les sens (mots très rares) → niveau des mots : simples, standards, compliqués (d'après la fréquence d'usage réelle de chaque mot).
- Mots anglais dans une partie en français (« snack ») → langue des mots : Français, 100 % français (sans mots venus de l'anglais), English, Español. Le créateur choisit ; celui qui rejoint voit les options en arrivant.
- On attendait trop longtemps l'autre → temps de réflexion : sans limite, 1 minute ou 2 minutes. Temps écoulé : on passe son tour ; pour une question, la vraie réponse part.
- Avatars : 24 emojis ou ta photo (réduite sur l'appareil à 128 × 128). En duel, l'adversaire voit ton avatar.
- Règles mises à jour (A1) : question toujours posée, options de partie.
- Tests : 93 (jeu), 13 (Firebase, dont un duel en anglais avec temps écoulé et mensonge refusé sans cœur), parcours navigateur de 23 étapes, 144 captures (4 styles × clair/sombre × 360/1280) sans débordement ni erreur.
- Rien à changer dans les règles de sécurité Firebase.


## 1.2.1 — 26/12/2026 — évaluation du design sur téléphones
- Testé sur 3 téléphones simulés (320, 412 et 384 px de large), en Papier clair, Papier sombre et Plat sombre : 20 écrans chacun, captures et contrôles automatiques (débordement, textes coupés, taille des boutons).
- Petits téléphones : les titres longs (« Sons, musique et voix », « Créer une partie ») passent sur deux lignes au lieu d'être coupés ; les prénoms ne sont plus coupés dans les cartes joueur (le nombre de coups est masqué sous 360 px).
- Interrupteurs : zone de toucher agrandie.
- Fin de partie : « Ton mot » montre toujours ton mot en entier (avant : des cases vides quand tu gagnais).

## 1.2.2 — 27/12/2026 — musique audible et voix dans l'appli Android
- Retour du test réel : « aucune musique de fond, aucune voix ».
- Voix absente dans l'appli Android : le moteur de l'appli (WebView) ne fournit pas de voix → l'appli branche maintenant la **voix du téléphone** (TextToSpeech d'Android), en français. Script `app/scripts/android-voix.mjs`, lancé après `tauri android init` par GitHub Actions et par `3_CREER_ANDROID.bat`.
- « À toi de jouer » n'était jamais dit à voix haute (seulement écrit) → il est dit au début de la partie et à chaque fois que c'est ton tour.
- Les phrases ne se coupent plus entre elles : elles attendent la fin de la précédente.
- Musique trop faible et trop grave pour un haut-parleur de téléphone (elle tournait, mais on ne l'entendait pas) → environ 4 fois plus forte, une octave plus haut, timbre plus riche. Le bouton « Essayer les sons » fait aussi entendre la musique quelques secondes.
- Vérifié : `scripts/audio.mjs` (voix Android simulée dans le navigateur : « À toi de jouer » dit, musique qui joue sans toucher l'écran), 93 tests, parcours de 23 étapes.
- Pas vérifié par moi : le son et la voix sur un vrai téléphone. Si la voix reste muette, vérifier dans les réglages Android que la « synthèse vocale » a une voix française installée.

## 1.2.3 — 27/12/2026 — sons plus forts et réglage du volume
- Retour du test réel : les sons « ting ting » et les clics sonnaient trop bas.
- Cause : volumes très faibles (crête d'environ −29 dB pour un clic, calculée d'après le code de la 1.2.2) et sons très courts.
- Sons du jeu et clics environ 4 à 8 fois plus forts et un peu plus longs, passés par un compresseur qui les rend forts sans grésiller. Crête mesurée dans le navigateur : environ −5 dB (0 dB = le maximum possible).
- Nouveau réglage « Volume des sons et de la musique » : Doux, Normal, Fort (Fort par défaut). La musique reste un peu en dessous des sons. Le volume de la voix suit les boutons de volume du téléphone.
- Vérifié : `scripts/audio.mjs` (niveau des clics et de la musique, voix simulée), 93 tests, parcours de 23 étapes. Pas vérifié : l'écoute sur un vrai téléphone.

## 1.2.4 — 27/12/2026 — voix enregistrées
- Retour du test réel : toujours aucune voix, pas de « À toi de jouer ».
- Cause probable (non prouvée sur le téléphone) : le pont vers la voix du téléphone (1.2.2) n'était pas en place quand la page démarrait, ou aucun moteur de voix français n'était prêt. Ce pont est retiré.
- Nouveau : **43 phrases enregistrées** en français (`web/public/voix/*.mp3`, environ 1 Mo), jouées comme les sons du jeu. Elles marchent donc partout où le son marche, sans dépendre du téléphone : « À toi de jouer », la question de l'adversaire pour chaque lettre, oui, non, temps écoulé, mensonge et cœurs restants, démasqué, ça devient chaud, victoire et défaite.
- Les phrases ne disent plus le prénom de l'adversaire (« Ton adversaire… ») : on ne peut pas enregistrer tous les prénoms.
- La musique baisse pendant que la voix parle.
- Fabrication : `outils/voix/fabriquer.py` (voix Piper « siwis », licence CC BY 4.0, mentionnée dans À propos), textes dans `outils/voix/phrases.json`.
- Vérifié : `scripts/audio.mjs` (les voix se chargent et se jouent dans un navigateur sans synthèse vocale, comme l'appli Android), 93 tests, parcours de 23 étapes. Pas vérifié : l'écoute elle-même (je ne peux pas entendre) ni le vrai téléphone.

## 1.3.0 — 27/12/2026 — sens des mots, voix des mensonges, essais limités
- **Sens des mots** : à la fin de la partie, le sens du mot de l'adversaire et de ton mot (nature, jusqu'à 3 sens, un exemple). Pendant le choix, bouton « 📖 Voir le sens de ce mot », et le sens de ton mot s'affiche une fois accepté. Source : Wiktionnaire en français (Internet nécessaire ; sinon un message et « Réessayer »). Les mots anglais et espagnols sont expliqués en français. Lecture vérifiée sur les vraies pages du Wiktionnaire (maison, chanter, élève, house, casa).
- **Voix des mensonges** (option de création, avec les cœurs, désactivée par défaut) : la voix annonce toujours les tours et les réponses ; activée, elle dit aussi tes mensonges et tes cœurs restants. En l'activant, un avertissement demande de vérifier que l'adversaire n'est pas dans la même pièce. Avant 1.3, la voix disait toujours les mensonges : c'est corrigé.
- Nouvelle phrase enregistrée : « Ton adversaire a joué. »
- **Essais limités** (option de création, activée par défaut) : 2 essais pour proposer le mot entier avec 4 ou 5 lettres, 3 avec 6 lettres, 4 avec 7 lettres et plus. Ensuite, le bouton « Proposer » se bloque et on continue avec des lettres (trouver toutes les lettres fait toujours gagner). Le robot suit la même règle. En duel, celui qui rejoint voit l'option ; un adversaire qui dépasserait ses essais est signalé comme triche.
- Règles (A1) mises à jour.
- Vérifié : 99 tests (dont 6 nouveaux), 13 tests Firebase, parcours de 23 étapes, `scripts/v13.mjs` (15 contrôles : options, avertissement, sens au choix et à la fin, essais épuisés), `scripts/audio.mjs`. Captures dans `captures/v1.3/`.
- Pas vérifié : sur ton vrai téléphone.
