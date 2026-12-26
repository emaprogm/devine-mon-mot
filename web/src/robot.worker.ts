/**
 * Calcul du coup du robot dans un Web Worker : le filtrage des milliers de mots
 * candidats ne bloque jamais l'interface.
 */
import {
  chooseBotMove,
  filterCandidates,
  type BotKnowledge,
  type BotLevel,
  type BotMove,
} from '@devine-mon-mot/shared';

export interface BotRequest {
  id: number;
  level: BotLevel;
  knowledge: BotKnowledge;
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
  const candidates = level === 'easy' ? [] : filterCandidates(words, knowledge);
  const move = chooseBotMove(level, knowledge, candidates, Math.random);
  self.postMessage({ id, move } satisfies BotResponse);
});
