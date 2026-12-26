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
