# Historique des demandes et des décisions

> Ce fichier résume, dans l'ordre, ce que la personne a demandé et ce qui a été décidé.
> Il sert à reprendre le projet avec un autre outil sans relire toute la conversation.
> La version qui répond à chaque demande est indiquée entre crochets. Le détail de chaque version est dans `VERSIONS.md`.

## Point de départ

- Le jeu « Devine mon mot » existait déjà, avec son dossier de conception (PDF), ses prompts et une maquette Figma.
- La demande de départ (« prompt 33 ») : faire une version PC (.exe) et Android (.apk) dans un nouveau dossier, `devine-mon-mot-app-pc-android`.
- Les règles fixées à ce moment sont toujours valables (section 2 de `ETAT_DU_PROJET.md`) :
  - le projet d'origine est gelé ;
  - le Figma fait foi et n'est jamais modifié ;
  - un projet Firebase est propre à cette version ;
  - aucune vraie clé secrète dans l'appli ;
  - chaque compte ne voit que ses propres données ;
  - on n'interrompt la personne que pour ce qu'elle seule peut faire ;
  - on ne dit jamais « ça marche » sans l'avoir vérifié.

## Versions 0.1 à 1.1

- 0.1, interface et partie contre le robot ; 0.2, applis Windows et Android ; 0.3, compte, synchronisation et duel en ligne ; 1.0, administration, tests et guide Firebase. [0.1 → 1.0]
- Demande « auto-évaluation et amélioration pour la rendre plus ludique et ergonomique, sans oublier le mode sombre pour chaque design ». La personne a apporté l'idée des **cœurs de mensonge**. [1.1]
- Préoccupation sur la page web : une page de téléchargement GitHub Pages et le jeu jouable dans le navigateur. [1.1]
- « Livre les deux versions dans livraisons, même la version PC .exe. » Les applis sont fabriquées par GitHub Actions, avec la clé de signature enregistrée comme secret GitHub `ANDROID_KEYSTORE_B64`. [1.1]

## Retours du premier vrai test (26/12/2026) → 1.2

Demandes de la personne :
- la fenêtre de question doit toujours apparaître, même sans cœur, et dire combien de mensonges ont été utilisés ;
- musique de fond qu'on peut couper, et sons des boutons activés par défaut ;
- écrans séparés pour la connexion, les thèmes, le mode sombre et la difficulté du robot ;
- options à la création de la partie :
  - mots simples, standards ou compliqués ;
  - mots 100 % français, espagnols, anglais ou mélangés ;
  - temps de réflexion de 1 ou 2 minutes ;
  - celui qui rejoint voit ces options ;
- un Figma plus simple, ou des thèmes simples blanc et noir ;
- avatars et photos ;
- une auto-évaluation, puis la réalisation, puis une feuille de route en MD de la V1 à la V10.

Réponse : la version 1.2.0 et `FEUILLE_DE_ROUTE.md`. [1.2.0]

Ensuite :
- « Prends le contrôle de mon téléphone pour désinstaller, réinstaller et tester le design. » Ce n'est pas possible : aucun outil n'atteint le téléphone. À la place, une évaluation du design sur 3 téléphones simulés, avec des corrections. [1.2.1]
- « Un MD de référence pour reprendre avec n'importe quel logiciel. » Réponse : `ETAT_DU_PROJET.md`.
- « Range dans le dossier de travail tout ce que je n'ai pas téléchargé, même les anciens fichiers. » Réponse :
  - les anciens fichiers sont **copiés** dans `archives/`, les originaux n'ont pas bougé ;
  - les captures et les images envoyées sont ajoutées ;
  - `archives/LISEZMOI-ARCHIVES.md` en fait la liste.

## Retours des tests du 27/12/2026 → 1.2.2 à 1.3.0

- « Aucune musique de fond, aucune voix qui dit "à toi de jouer". » La musique était trop faible et trop grave, et la phrase « À toi de jouer » n'était jamais dite. Une première tentative a utilisé la voix du téléphone. [1.2.2]
- « Ouvre l'appli sur mon téléphone et fais les tests ; les ting ting et les clics ne sonnent pas fort. » Toujours impossible de manipuler le téléphone, et je ne peux pas entendre. Les sons sont plus forts et un réglage du volume est ajouté. [1.2.3]
- « Toujours pas de voix ; si tu as vraiment généré les voix, donne-moi le chemin. » Il n'y avait pas encore de fichiers. Décision : **voix enregistrées** à l'avance, jouées comme les sons, sans le prénom de l'adversaire. Pour les écouter : `livraisons\1.2.4\voix-a-ecouter`. [1.2.4]
- Nouvelles demandes, dans le même message :
  - **sens des mots** à la fin de la partie et pendant le choix du mot ;
  - la voix annonce toujours « ton adversaire a joué » et « à toi de jouer » ;
  - option **voix des mensonges** à la création, avec l'avertissement « assurez-vous que votre adversaire n'est pas dans la même salle » ;
  - **essais limités** pour proposer le mot entier, séparés des cœurs, selon la longueur du mot.

  Réponse : la version 1.3.0. Les nombres d'essais (2, 3, 4) ont été choisis par défaut, un de plus que les cœurs. La personne a dit : « ça me va, je vais tester ». [1.3.0]
- « Fais un MD qui résume l'état des lieux pour continuer avec une autre IA, et assure-toi que tout est dans le dossier du projet. » Réponse : la mise à jour de `ETAT_DU_PROJET.md`, ce fichier, et la vérification du dossier.

## Ce que la personne attend maintenant

- Elle teste la 1.3.0 sur son téléphone, puis donne son retour : voix, prononciation, volume, essais, sens des mots.
- Décisions encore ouvertes :
  - une maquette Figma simplifiée ;
  - les nombres d'essais définitifs.

## Ce qui ne peut être fait que par la personne

- Installer l'APK sur son téléphone et écouter.
- Garder une copie de `cles\devine-mon-mot-test.jks` hors du PC.
- Supprimer à la main ce qui fait doublon, car l'assistant ne peut pas supprimer de fichiers sur le PC :
  - `livraisons\FEUILLE_DE_ROUTE.md` ;
  - `archives\envoi` ;
  - les dossiers `morceaux` de `livraisons\1.2.4` et `livraisons\1.3.0` ;
  - `app\android` et `app\scripts\android-voix.mjs`, qui ne servent plus.
- Tout ce qui touche aux comptes : la console Firebase, GitHub, et un futur compte Google Play.
