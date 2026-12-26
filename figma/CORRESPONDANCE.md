# Correspondance avec la maquette Figma

Fichier Figma : « Devine mon mot » (clé CQN6k3rcZeVn65hPSA4fzU), lu seulement, jamais modifié.

## Ce qui vient de Figma
- `figma/variables.json` : export exact des variables (8 modes : 4 styles × clair/sombre).
- `web/src/styles/tokens.css` est généré à partir de ce fichier (`python3 web/scripts/tokens.py`). Les noms sont les mêmes : `couleur/bg` devient `--couleur-bg`.
- Polices : Poppins, Alfa Slab One, Caveat, Fredoka (fichiers dans `web/public/fonts`, licence SIL OFL 1.1).
- Composants (`web/src/ui.ts` + `web/src/styles/app.css`) : case_mot, touche_lettre, btn, champ_texte, carte_joueur, bandeau, option_choix, interrupteur, carte_style, tuile_stat, qr_code, chargement, en-têtes téléphone et PC.

## Écrans
| Écran | Figma téléphone | Figma PC | Code |
|---|---|---|---|
| E1 Chargement | 15:177 | 19:11 | `E1()` |
| E2 Accueil | 5:156 | 19:34 | `E2()` |
| R1 Contre le robot | 15:198 | 19:171 | `R1()` |
| D1 Créer un duel | 15:262 | 19:236 | `D1()` |
| D2 Partie créée | 15:315 | 19:271 | `D2()` |
| D3 Rejoindre | 16:510 | 20:391 | `D3()` |
| J1 Mot secret | 16:580 | 20:426 | `J1()` |
| J2 Partie | 5:3 | 20:479 | `J2()` |
| J3 Fin | 17:625 | 20:881 | `J3()` |
| J4 Problème | 17:986 | 20:1043 | `J4()` |
| A1 Règles | 18:1191 | 21:612 | `A1()` |
| A2 Réglages | 18:1293 | 21:720 | `A2()` |
| A3 À propos | 18:1561 | 21:999 | `A3()` |
| S1 Profil | 18:1593 | 21:1041 | `S1()` |

Images de référence : `figma/references/` (copies des captures Figma). Comparaisons côte à côte : `figma/comparaisons/`.

## Écarts voulus avec Figma (version 1.0)
1. Barre d'état du téléphone (heure, batterie) et barre de fenêtre Windows : non codées, c'est le système qui les affiche.
2. D1, D2, D3 : le duel par Wi‑Fi est remplacé par un duel en ligne (décision de l'étape 0). Le texte « même Wi‑Fi » de D1 devient « Le duel se joue en ligne… ». Dans D2, le panneau « Adresse à ouvrir » est remplacé par le bandeau « Ton ami ouvre « Rejoindre une partie » et tape ce code. ». Le QR contient le code.
3. A2 : « Vibrations » n'apparaît que sur Android (un PC ne vibre pas).
4. J2 PC, « Derniers coups » : seules les lettres sont listées, pas encore les mots proposés.
5. J1 : les propositions de mots sont tirées au hasard dans le dictionnaire (la maquette montre MAISON, JARDIN…).

## Créé sans maquette (même style que le reste)
1. Fenêtre « Quitter la partie ? » (bouton Quitter ou retour pendant une partie).
2. A2 : panneau « Compte et synchronisation » : champs e-mail et mot de passe, Se connecter, Créer un compte, Mot de passe oublié ; une fois connecté : adresse, état, Se déconnecter, Administration (si administrateur), identifiant du compte.
3. A2 : panneau « Sauvegarde » avec Exporter et Importer, et ses messages de réussite ou d'erreur.
4. A2 : ligne « Version 1.0.0 ».
5. S1 : état vide « Aucune partie pour l'instant » et « – » pour « coups au mieux ».
6. J2 : message « Aucun coup pour l'instant » dans Derniers coups (PC).
7. Point de synchronisation dans l'en-tête (vert, orange, cercle rouge ; texte affiché sur PC). Sur l'accueil téléphone, qui n'a pas d'en-tête, il est en haut à droite avec son texte. Absent quand Firebase n'est pas configuré.
8. Fenêtre « Se déconnecter ? » (rien n'est effacé).
9. D1 et D3 sans compte : bandeau « connecte-toi d'abord » et bouton « Me connecter ».
10. Écran Administration (téléphone et PC), dans le style des tuiles du profil.
11. J3 : bandeau rouge quand les réponses de l'adversaire ne correspondent pas à son mot ; bandeau « propose une revanche » / « en attente ».
12. E2 : bandeau « Une partie en ligne est en cours » et bouton « Reprendre la partie ».
13. Fenêtre « Quitter la partie ? » en duel : « ton adversaire gagnera ».
14. Cœurs de mensonge (1.1) : option dans R1 et D1, fenêtre « X demande : y a-t-il un « A » dans ton mot ? » avec ton mot et la lettre entourée, rangées de cœurs (les tiens, et ceux de l'adversaire en gris car cachés), touche « ? » pour redemander une lettre ratée, bandeau « X réfléchit… » avec trois points, annonces animées avec emoji en haut de l'écran, cases de ton mot qui pulsent quand ça chauffe, panneau « Les mensonges de la partie » sur J3, partie « Les cœurs de mensonge » dans A1, réglages Musique de fond et Voix dans A2. Tout utilise les variables du style choisi, donc chaque style a sa version sombre. Captures : `captures/coeurs/`.
15. Version 1.2 (demande explicite après le test : séparer les éléments) : A2 devient un menu (une ligne par sujet) et chaque sujet a son écran (A2T Clair ou sombre avec trois grandes cartes, A2S Style du jeu, A2O Sons musique et voix, A2R Difficulté du robot, A2B Sauvegarde) ; écran C1 « Mon compte » ; S2 « Mon avatar » (grille d'emojis et photo) ; avatars dans les cartes joueur, l'accueil et le profil ; options Langue des mots, Niveau des mots, Temps de réflexion dans R1 et D1 ; résumé des options sur J1 ; minuteur et bouton 🎵 sur J2 ; compteur de mensonges sous ton mot et dans la fenêtre de question. La maquette Figma n'a pas été modifiée (règle n° 1) : ces écrans suivent ses jetons de couleurs, polices et rayons. Captures : `captures/v1.2/`.
Captures : `captures/en-ligne/` (360, 412 et 1280 px, clair et sombre, aucun débordement horizontal).

## Comment les captures ont été vérifiées
- Captures automatiques (`web/scripts/captures.mjs`) de tous les écrans à 360, 390, 412 et 1280 px, dans les 4 styles, clair et sombre : aucun débordement en largeur détecté.
- Comparaison à l'œil, côte à côte, pour Papier clair (téléphone et PC) et Bois sombre (Réglages).
