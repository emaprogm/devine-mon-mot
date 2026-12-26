/**
 * Calcul du coup du robot dans un Web Worker : le filtrage des milliers de mots
 * candidats ne bloque jamais l'interface.
 */
import {
  chooseBotMove,
  chooseBotMoveWithLies,
  filterCandidates,
  type BotKnowledge,
  type BotLevel,
  type BotMove,
} from '@devine-mon-mot/shared';

export interface BotRequest {
  id: number;
  level: BotLevel;
  knowledge: BotKnowledge;
  /** Variante cœurs de mensonge : l'adversaire peut avoir menti. */
  lies?: boolean;
  /** Nombre de fois où chaque lettre a été demandée, et cœurs de l'adversaire. */
  asked?: Record<string, number>;
  coeurs?: number;
  /** Formes normalisées des mots de la bonne longueur (envoyées une fois par partie). */
  words?: string[];
}

export interface BotResponse {
  id: number;
  move: BotMove;
}

let words: string[] = [];

self.addEventListener('message', (event: MessageEvent<BotRequest>) => {
  const { id, level, knowledge } = event.data;
  if (event.data.words) words = event.data.words;
  const move = event.data.lies
    ? chooseBotMoveWithLies(level, knowledge, words, Math.random, event.data.asked, event.data.coeurs)
    : chooseBotMove(level, knowledge, level === 'easy' ? [] : filterCandidates(words, knowledge), Math.random);
  self.postMessage({ id, move } satisfies BotResponse);
});
