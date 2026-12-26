/**
 * Robot de Devine mon mot : trois niveaux.
 *  - facile : lettres dans l'ordre des fréquences du français, 30 % d'erreurs volontaires ;
 *  - moyen : filtre les mots compatibles et joue la lettre la plus présente parmi eux ;
 *  - difficile : filtre et joue la lettre qui répartit le mieux les mots restants.
 * Les niveaux moyen et difficile proposent le mot entier quand il reste un ou deux mots.
 *
 * Fonctions pures : l'appelant les exécute hors du fil de l'interface (Web Worker,
 * isolate Dart, tâche tokio) et ajoute le délai de réflexion.
 */
import type { Random } from './random.js';
import { randomInt } from './random.js';

export type BotLevel = 'easy' | 'medium' | 'hard';
export const BOT_LEVELS: readonly BotLevel[] = ['easy', 'medium', 'hard'];

/** Lettres du français de la plus fréquente à la plus rare (texte courant). */
export const FRENCH_LETTER_FREQUENCY = 'EASITNRULODCPMVQFBGHJXYZWK';
export const EASY_ERROR_RATE = 0.3;
export const BOT_DELAY_MIN_MS = 800;
export const BOT_DELAY_MAX_MS = 1500;

/** Ce que le robot sait du mot à deviner. */
export interface BotKnowledge {
  /** Lettre trouvée ou null, par position. */
  revealed: readonly (string | null)[];
  /** Lettres déjà jouées (trouvées ou ratées). */
  played: readonly string[];
  /** Mots entiers déjà proposés à tort. */
  wrongWords: readonly string[];
}

export type BotMove = { kind: 'letter'; letter: string } | { kind: 'word'; word: string };

/** Délai de réflexion aléatoire, de 0,8 à 1,5 seconde. */
export function botDelayMs(random: Random): number {
  return BOT_DELAY_MIN_MS + randomInt(BOT_DELAY_MAX_MS - BOT_DELAY_MIN_MS + 1, random);
}

/** Choisit le mot secret du robot parmi les mots de longueur n. */
export function pickBotWord(words: readonly string[], random: Random): string {
  if (words.length === 0) throw new Error('Aucun mot disponible');
  return words[randomInt(words.length, random)] as string;
}

/**
 * Mots (forme normalisée) compatibles avec ce que le robot sait :
 * chaque lettre trouvée est exactement aux positions révélées, et aucune lettre
 * ratée n'apparaît.
 */
export function filterCandidates(words: readonly string[], k: BotKnowledge): string[] {
  const n = k.revealed.length;
  const missed = new Set(k.played.filter((l) => !k.revealed.includes(l)));
  const found = new Set(k.revealed.filter((l): l is string => l !== null));
  const wrong = new Set(k.wrongWords);
  return words.filter((w) => {
    if (w.length !== n || wrong.has(w)) return false;
    for (let i = 0; i < n; i++) {
      const c = w[i] as string;
      const r = k.revealed[i];
      if (r !== null && r !== undefined) {
        if (c !== r) return false;
      } else if (found.has(c) || missed.has(c)) {
        return false;
      }
    }
    return true;
  });
}

/** Coup suivant du robot. `candidates` vaut filterCandidates(...) pour les niveaux moyen et difficile. */
export function chooseBotMove(
  level: BotLevel,
  k: BotKnowledge,
  candidates: readonly string[],
  random: Random,
): BotMove {
  const unplayed = [...FRENCH_LETTER_FREQUENCY].filter((l) => !k.played.includes(l));
  if (unplayed.length === 0) throw new Error('Plus aucune lettre à jouer');

  if (level === 'easy') {
    if (random() < EASY_ERROR_RATE) {
      return { kind: 'letter', letter: unplayed[randomInt(unplayed.length, random)] as string };
    }
    return { kind: 'letter', letter: unplayed[0] as string };
  }

  if (candidates.length > 0 && candidates.length <= 2) {
    return { kind: 'word', word: candidates[randomInt(candidates.length, random)] as string };
  }
  if (candidates.length === 0) {
    // Mot hors de la liste du robot : repli sur l'ordre des fréquences.
    return { kind: 'letter', letter: unplayed[0] as string };
  }

  const scored = unplayed.map((letter) => ({
    letter,
    score:
      level === 'medium' ? presence(candidates, letter) : -expectedRemaining(candidates, letter),
  }));
  // Le tri est stable : à score égal, la lettre la plus fréquente en français l'emporte.
  scored.sort((a, b) => b.score - a.score);
  return { kind: 'letter', letter: (scored[0] as { letter: string }).letter };
}

/** Nombre de mots candidats qui contiennent la lettre. */
function presence(candidates: readonly string[], letter: string): number {
  let count = 0;
  for (const w of candidates) if (w.includes(letter)) count++;
  return count;
}

/**
 * Nombre moyen de mots restant après avoir joué la lettre : les candidats sont
 * regroupés selon les positions où la lettre apparaîtrait. Plus c'est petit, mieux
 * la lettre répartit les candidats.
 */
function expectedRemaining(candidates: readonly string[], letter: string): number {
  const groups = new Map<string, number>();
  for (const w of candidates) {
    let key = '';
    for (let i = 0; i < w.length; i++) if (w[i] === letter) key += String.fromCharCode(65 + i);
    groups.set(key, (groups.get(key) ?? 0) + 1);
  }
  let sum = 0;
  for (const size of groups.values()) sum += size * size;
  return sum / candidates.length;
}
