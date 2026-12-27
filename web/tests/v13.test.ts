// Version 1.3 : essais limités pour proposer le mot entier.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Dictionary, type DictFile } from '@devine-mon-mot/dict';
import { essaisPour, Game, parseHostMessage, serialize, type HostMessage, type Outgoing } from '@devine-mon-mot/shared';
import { initialView, reduce } from '../src/state.js';
import { essaisDe, motsRates, replay, type Coup, type GameDoc } from '../src/duel/logic.js';

const fr = new Dictionary(JSON.parse(readFileSync(new URL('../public/dict.fr.json', import.meta.url), 'utf8')) as DictFile);
const A = 'joueur-A1', B = 'joueur-B1';
const to = (out: Outgoing[], id: string): HostMessage[] => out.filter((o) => o.to === id).map((o) => o.msg);

describe('essais limités', () => {
  it('nombre d’essais selon la longueur : 2, 3, puis 4', () => {
    expect([4, 5, 6, 7, 10].map(essaisPour)).toEqual([2, 2, 3, 4, 4]);
  });

  it('après les essais, le mot entier est refusé mais les lettres restent permises', () => {
    const game = new Game({ code: 'KZPD', n: 6, dictionary: fr, random: () => 0.1, essais: true });
    game.addPlayer(A, 'Léa'); game.addPlayer(B, 'Sam');
    game.setWord(A, 'ballon');
    const debut = game.setWord(B, 'maison');
    expect(to(debut, A)).toContainEqual({ v: 1, t: 'essais', each: 3 });
    let seqA = 1, seqB = 1;
    // B joue des lettres absentes de « ballon », une par tour.
    const lettresB = [...'ZWXKQJYVUTRS'];
    const tourB = () => { if (game.turn === B) game.guessLetter(B, lettresB.shift()!, seqB++); };
    tourB();
    for (let i = 0; i < 3; i++) {
      expect(to(game.guessWord(A, 'cheval', seqA++), A)[0]).toMatchObject({ t: 'wordResult', correct: false });
      tourB();
    }
    const refus = game.guessWord(A, 'maison', seqA);
    expect(to(refus, A)).toEqual([{ v: 1, t: 'error', code: 'noAttempts' }]);
    expect(game.phase).toBe('playing');
    const lettre = game.guessLetter(A, 'M', seqA++);
    expect(to(lettre, A).some((m) => m.t === 'letterResult')).toBe(true);
    // Toutes les lettres trouvées : A gagne quand même.
    for (const L of 'AISON') { tourB(); game.guessLetter(A, L, seqA++); }
    expect(game.winner).toBe(A);
  });

  it('sans l’option, les essais restent illimités', () => {
    const game = new Game({ code: 'KZPD', n: 5, dictionary: fr, random: () => 0.1 });
    game.addPlayer(A, 'Léa'); game.addPlayer(B, 'Sam');
    game.setWord(A, 'fleur');
    expect(to(game.setWord(B, 'arbre'), A).some((m) => m.t === 'essais')).toBe(false);
    let seqA = 1, seqB = 1;
    for (const L of 'ZWXKQ') {
      expect(to(game.guessWord(A, 'pomme', seqA++), A)[0]).toMatchObject({ t: 'wordResult', correct: false });
      game.guessLetter(B, L, seqB++);
    }
  });

  it('le message « essais » passe la validation et l’écran compte les mots ratés', () => {
    expect(parseHostMessage(serialize({ v: 1, t: 'essais', each: 3 }))).toEqual({ ok: true, msg: { v: 1, t: 'essais', each: 3 } });
    let v = reduce(initialView('robot', 6), { v: 1, t: 'start', yourTurn: true });
    v = reduce(v, { v: 1, t: 'essais', each: 3 });
    v = reduce(v, { v: 1, t: 'wordResult', by: 'you', word: 'CHEVAL', correct: false, seq: 1 });
    v = reduce(v, { v: 1, t: 'wordResult', by: 'opponent', word: 'BALLON', correct: false, seq: 1 });
    expect(v.essais - v.myWrongWords).toBe(2);
  });

  it('duel : essais de la partie et mots ratés comptés (sans les « temps écoulé »)', () => {
    const g = { n: 6, options: { langue: 'fr', niveau: 'standards', delai: 0, essais: true } } as Pick<GameDoc, 'n' | 'options'>;
    expect(essaisDe(g)).toBe(3);
    expect(essaisDe({ n: 6 })).toBe(0);
    const c = (idx: number, value: string, correct: boolean): Coup => ({ round: 0, idx, by: 'host', kind: 'word', value, result: { correct }, at: 0 });
    expect(motsRates([c(1, 'CHEVAL', false), c(2, 'Z', false), c(3, 'BALLON', false), { ...c(4, 'MAISON', false), by: 'guest' }], 'host', 0)).toBe(2);
  });

  it('duel : le message « essais » est rejoué au début de la partie', () => {
    const now = 1;
    const g: GameDoc = { code: 'ABCD', n: 6, round: 0, status: 'playing', premier: 'host', turn: 'host', members: ['h', 'g'],
      host: { uid: 'h', name: 'Léa', commit: { round: 0, hash: 'x' } }, guest: { uid: 'g', name: 'Sam', commit: { round: 0, hash: 'y' } },
      startedAt: now, endedAt: null, winner: null, reason: null, createdAt: now, updatedAt: now, options: { langue: 'fr', niveau: 'standards', delai: 0, essais: true } } as unknown as GameDoc;
    const r = replay(g, [], 'host', { round: 0, original: 'ballon', normalized: 'BALLON', salt: 's' } as never, () => 0.5);
    expect(r.messages.some((k) => k.msg.t === 'essais' && k.msg.each === 3)).toBe(true);
  });
});
