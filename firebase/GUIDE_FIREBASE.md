# Créer le projet Firebase (une seule fois, environ 15 minutes)

C'est la seule étape que je ne peux pas faire à ta place : il faut ton compte Google.
Tout est gratuit (offre **Spark**) : on ne te demande pas de carte bancaire. Si un écran te propose de passer à l'offre « Blaze » (payante), refuse.

Les noms des boutons peuvent changer un peu selon la mise à jour de la console Firebase. Si un bouton n'a pas exactement le même nom, prends celui qui s'en approche le plus.

## 1. Créer le projet
1. Va sur https://console.firebase.google.com et connecte-toi avec ton compte Google.
2. Clique sur **Créer un projet** (ou **Ajouter un projet**).
3. Nom du projet : `devine-mon-mot-app` (ou un autre nom ; il ne se voit pas dans le jeu). Coche les conditions, puis **Continuer**.
4. Google Analytics : **désactive-le** (le jeu n'en a pas besoin), puis **Créer le projet**.
5. Quand c'est prêt : **Continuer**.

## 2. Activer la connexion par e-mail
1. Dans le menu de gauche : **Créer** (ou **Build**) puis **Authentication**.
2. Clique sur **Commencer**.
3. Onglet **Mode de connexion** : clique sur **Adresse e-mail/Mot de passe**.
4. Active le premier interrupteur (**Activer**). Laisse « Lien envoyé par e-mail » désactivé.
5. **Enregistrer**.

## 3. Créer la base de données
⚠ **L'emplacement que tu choisis ici est définitif** : il ne pourra plus jamais être changé pour ce projet.
1. Menu de gauche : **Créer** puis **Firestore Database**.
2. **Créer une base de données**.
3. Si on te demande l'édition : **Standard**.
4. Identifiant de la base : laisse `(default)`.
5. Emplacement : choisis **europe-west9 (Paris)**. Puis **Suivant**.
6. Choisis **Démarrer en mode production**, puis **Créer**.

## 4. Mettre les règles de sécurité
Ce sont elles qui protègent les données : chaque compte ne voit et ne modifie que ses propres données.
1. Dans Firestore Database, onglet **Règles**.
2. Efface tout le texte.
3. Ouvre le fichier `firebase\firestore.rules` de ce dossier avec le Bloc-notes, sélectionne tout (Ctrl+A), copie (Ctrl+C).
4. Colle dans la console (Ctrl+V), puis clique sur **Publier**.

## 5. Récupérer la configuration de l'appli
1. En haut à gauche, clique sur la roue dentée à côté de « Vue d'ensemble du projet », puis **Paramètres du projet**.
2. En bas, partie **Vos applications** : clique sur l'icône **</>** (Web).
3. Surnom de l'application : `devine-mon-mot`. Ne coche pas « Firebase Hosting ». Clique sur **Enregistrer l'application**.
4. Un bloc de code apparaît, avec `const firebaseConfig = { apiKey: "...", authDomain: "...", ... }`.
5. Copie ce bloc et **envoie-le-moi** dans la conversation. Ce n'est pas un secret (il est dans toute appli Firebase) : ce sont les règles de l'étape 4 qui protègent les données.

Si tu préfères le faire toi-même : ouvre `web\src\sync-config.ts` avec le Bloc-notes et remplace la ligne
`export const syncConfig: SyncConfig | null = null;`
par
```ts
export const syncConfig: SyncConfig | null = {
  apiKey: '…',
  authDomain: '…',
  projectId: '…',
  appId: '…',
};
```
(avec les valeurs copiées), enregistre, puis relance `2_CREER_WINDOWS.bat` et `3_CREER_ANDROID.bat`.

## 6. Autoriser la page web
1. Dans **Authentication**, onglet **Paramètres** (ou **Settings**), rubrique **Domaines autorisés**.
2. **Ajouter un domaine** : `emaprogm.github.io`, puis **Ajouter**.

## 7. Te donner l'accès Administration
1. Ouvre le jeu (avec la configuration remplie), va dans **Réglages**, crée ton compte.
2. En bas de la partie « Compte et synchronisation », note l'**Identifiant du compte** (une suite de lettres et de chiffres).
3. Dans la console : **Firestore Database**, onglet **Données**, **Commencer une collection**.
4. ID de la collection : `admins`. **Suivant**.
5. ID du document : colle ton identifiant du compte.
6. Champ : `ok`, type **boolean**, valeur **true**. **Enregistrer**.
7. Dans le jeu, ferme et rouvre l'appli : le bouton **Administration** apparaît dans Réglages.

## Ce que l'offre gratuite permet
Par jour : 50 000 lectures, 20 000 écritures, 20 000 suppressions ; 1 Gio stocké. Pour quelques amis, c'est très large.
Si la limite est atteinte, le jeu continue sur l'appareil et la synchro reprend le lendemain. Le détail est dans la console : **Utilisation et facturation**.
