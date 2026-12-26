/**
 * Configuration Firebase de Devine mon mot.
 *
 * Tant que `syncConfig` vaut null, l'appli marche sur l'appareil seulement
 * (pas de compte, pas de duel en ligne).
 *
 * Pour brancher Firebase : remplace null par l'objet donné par la console Firebase
 * (Paramètres du projet > Vos applications > Configuration du SDK), par exemple :
 *   export const syncConfig: SyncConfig | null = {
 *     apiKey: '…', authDomain: '…', projectId: '…', storageBucket: '…', messagingSenderId: '…', appId: '…',
 *   };
 *
 * Ce n'est pas un secret : ce sont les règles de sécurité (firebase/firestore.rules)
 * qui protègent les données. Ne jamais mettre ici une vraie clé secrète.
 */
export interface SyncConfig { apiKey: string; authDomain: string; projectId: string; appId: string; storageBucket?: string; messagingSenderId?: string }
export const syncConfig: SyncConfig | null = null;
