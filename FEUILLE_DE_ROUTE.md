# Feuille de route : de la V1 à la V10

Ce document décrit comment faire grandir « Devine mon mot » version après version.
Chaque version est jouable et testée avant de passer à la suivante. Une version = un objectif clair, pas tout à la fois.

Légende : ✅ fait · 🔜 prochaine · 💡 idée à confirmer

---

## V1 — Le jeu complet (✅ 1.0 à 1.2)

**Objectif : un jeu fini, beau, qu'on peut installer et partager.**

| Version | Contenu | État |
|---|---|---|
| 1.0 | Robot, duel en ligne par code, comptes, synchronisation PC ↔ téléphone, administration, appli Windows et APK | ✅ |
| 1.1 | Cœurs de mensonge, voix, musique, annonces animées, « ça devient chaud » | ✅ |
| 1.2 | Après le premier test : question toujours posée (suspense), compteur de mensonges, réglages séparés, écran de connexion, avatars et photo, langue des mots (français, 100 % français, anglais, espagnol), niveau des mots, temps de réflexion, sons des boutons | ✅ |

**À vérifier en vrai avant la V2 :** une soirée de jeu à 2 ou 3 personnes, sur Android et sur PC, en notant ce qui gêne.

---

## V2 — Le son et la voix partout (🔜)

**Objectif : la même ambiance sur tous les appareils.**

- **Voix dans l'appli Android.** Aujourd'hui, la voix marche dans le navigateur et sur PC, mais pas dans l'appli Android (le moteur de l'appli n'y donne pas accès). Deux solutions :
  - brancher la voix du téléphone (petit module Android à ajouter à l'appli) ;
  - ou enregistrer les phrases à l'avance (fichiers audio) : voix plus belle, mais il faut une phrase par lettre (« Il demande s'il y a un A… »), soit environ 60 petits fichiers.
- **Vraie musique** : 2 ou 3 morceaux libres de droits (calme, tendu, victoire) au lieu de la musique fabriquée par l'appli.
- **Volume** séparé pour musique, sons et voix.
- **Jingles** : début de partie, mensonge démasqué, victoire.
- **Vibrations** plus riches sur Android (lettre trouvée, mensonge démasqué).

*Fait en 1.2.2 : la voix du téléphone est branchée dans l'appli Android.*

---

## V3 — Mieux accueillir les nouveaux (🔜)

**Objectif : quelqu'un qui n'a jamais joué comprend en 1 minute.**

- **Tutoriel en 3 écrans** au premier lancement (choisir un mot, demander une lettre, mentir avec un cœur).
- **Partie d'entraînement guidée** contre le robot, avec des bulles d'aide.
- **Maquette simplifiée** : refaire une nouvelle maquette Figma « simple » (l'ancienne reste intacte), avec moins d'éléments par écran, puis l'appliquer.
- **Thème « Simple » blanc / noir** très épuré, en plus des 4 styles.
- Filtre de **mots grossiers ou gênants** dans les propositions (liste à relire ensemble).

---

## V4 — Jouer entre amis plus facilement (🔜)

**Objectif : inviter et retrouver ses amis sans échanger de code.**

- **Liste d'amis** : ajouter un ami par son pseudo ou un lien.
- **Inviter en un clic** : l'ami reçoit l'invitation dans l'appli.
- **Lien d'invitation** à envoyer par WhatsApp / SMS (ouvre directement la partie, appli ou navigateur).
- **Historique des duels** contre chaque ami (victoires, défaites).
- **Pseudo unique** et avatar visible par les amis.

*Attention sécurité : chacun ne voit que le pseudo et l'avatar de ses amis, jamais leur e-mail.*

---

## V5 — Les notifications (💡)

**Objectif : ne plus attendre devant l'écran.**

- **Notification** « C'est à toi de jouer » et « Michel t'invite à jouer » (Android et PC).
- **Parties lentes** : une partie peut durer une journée, chacun joue quand il veut (comme aux échecs par correspondance). Le temps de réflexion devient alors « 1 heure » ou « 24 heures ».
- Rappel doux quand une partie attend depuis longtemps.

*Il faudra un petit service en ligne (Firebase Cloud Messaging et une fonction serveur) : vérifier qu'on reste dans l'offre gratuite.*

---

## V6 — Progression et récompenses (💡)

**Objectif : donner envie de revenir.**

- **Niveaux du joueur** (points gagnés à chaque partie).
- **Badges** : « Menteur parfait » (3 mensonges jamais démasqués), « Détective » (démasquer 10 mensonges), « Éclair » (trouver en moins de 5 coups)…
- **Série de jours joués**.
- **Défi du jour** : le même mot pour tout le monde, comparer son nombre de coups.
- Nouveaux avatars et cadres débloqués avec les badges.

---

## V7 — Classements et tournois (💡)

**Objectif : de la compétition saine.**

- **Classement entre amis** (semaine, mois).
- **Mini-tournois** à 4 ou 8 joueurs, élimination directe.
- **Classement mondial** optionnel (avec pseudo seulement).
- Anti-triche renforcé côté serveur pour les parties classées.

---

## V8 — Nouveaux modes de jeu (💡)

**Objectif : varier les plaisirs.**

- **Mode équipe** : 2 contre 2, on se concerte en chat.
- **Mode thème** : mots d'un seul sujet (animaux, cuisine, sport, pays…). Il faudra des listes de mots par thème.
- **Mode chrono** : 3 minutes pour trouver un maximum de mots.
- **Mode sans clavier** : on pose sa question à voix haute (reconnaissance vocale).
- **Plus de langues** : portugais, italien, allemand, lingala, wolof… selon les joueurs.

---

## V9 — Une vraie communauté (💡)

**Objectif : un jeu vivant.**

- **Chat rapide** pendant la partie (emojis et phrases toutes faites, pour rester poli).
- **Signaler un joueur** et outils de modération dans l'administration.
- **Page publique du jeu** plus riche : actualités, captures, vidéo.
- **Applis dans les magasins** : Google Play (puis Microsoft Store), avec mises à jour automatiques. Demande un compte développeur Google (environ 25 $ une fois).

---

## V10 — Jeu mûr et durable (💡)

**Objectif : un jeu stable qui peut vivre longtemps.**

- **Version iPhone** (demande un Mac et un compte Apple développeur, 99 $ par an).
- **Accessibilité complète** : lecteur d'écran, contrastes, grandes polices, daltonisme.
- **Statistiques détaillées** pour le joueur (lettres les plus jouées, taux de mensonge…).
- **Financement léger** si besoin, sans gâcher le jeu : thèmes ou avatars en option, jamais de publicité pendant une partie.
- Tableau de bord d'administration complet : usage, coûts Firebase, erreurs.

---

## Comment on avance

1. **Une version à la fois.** On écrit en une page ce qu'elle contient.
2. **On teste à plusieurs** sur de vrais appareils, et on note ce qui gêne.
3. **Auto-évaluation** : ce qui n'allait pas → ce qui a changé (voir `VERSIONS.md`).
4. **On fabrique l'APK et le .exe**, on les publie sur la page de téléchargement.
5. **Chaque nouveauté reste réglable** (on peut la couper dans Réglages) si elle ne plaît pas à tout le monde.

**Choses qui ne se font qu'avec toi :** comptes payants (Google Play, Apple), choix des voix et des musiques, liste des mots grossiers à filtrer, et tout changement de la base de données en ligne.
