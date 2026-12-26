// Variante « cœurs de mensonge » : moteur, écran, robot.
import { describe, expect, it } from 'vitest';
import { loadDictionary } from '@devine-mon-mot/dict/load';
import {
  chooseBotMoveWithLies, coeursPour, Game, parseHostMessage, seededRandom, serialize,
  type HostMessage, type Outgoing,
} from '@devine-mon-mot/shared';
import { LocalSession, type BotBrain } from '../src/robot-session.js';
import { initialView, reduce, type GameView } from '../src/state.js';

const dictionary = loadDictionary();
const A = 'joueur-A1', B = 'joueur-B1';
const to = (out: Outgoing[], id: string): HostMessage[] => out.filter((o) => o.to === id).map((o) => o.msg);

/** Léa (A, « ballon ») commence ; Hugo (B, « maison ») a 2 cœurs comme elle. */
function setup() {
  const game = new Game({ code: 'KZPD', n: 6, dictionary, random: () => 0.1, coeurs: true });
  game.addPlayer(A, 'Léa'); game.addPlayer(B, 'Hugo');
  game.setWord(A, 'ballon');
  const start = game.setWord(B, 'maison');
  return { game, start };
}

describe('cœurs de mensonge : moteur', () => {
  it('donne 1, 2 ou 3 cœurs selon la longueur', () => {
    expect([4, 5, 6, 7, 10].map(coeursPour)).toEqual([1, 1, 2, 3, 3]);
  });

  it('annonce les cœurs au début, et les messages passent la validation', () => {
    const { start } = setup();
    expect(to(start, A)).toContainEqual({ v: 1, t: 'coeurs', each: 2 });
    for (const o of start) expect(parseHostMessage(serialize(o.msg)).ok).toBe(true);
  });

  it('le propriétaire répond : vérité gratuite, mensonge à un cœur, puis vérité obligée', () => {
    const { game } = setup();
    // A demande M : B est interrogé, A attend.
    let out = game.guessLetter(A, 'M', 1);
    expect(to(out, B)).toEqual([{ v: 1, t: 'letterAsked', letter: 'M', coeurs: 2 }]);
    expect(to(out, A)).toEqual([{ v: 1, t: 'waitingAnswer', letter: 'M' }]);
    expect(game.guessWord(A, 'maison', 2)[0]?.msg).toMatchObject({ t: 'error' });
    // B ment : « non ».
    out = game.answerLetter(B, true);
    expect(to(out, A)[0]).toMatchObject({ t: 'letterResult', letter: 'M', positions: [] });
    expect(game.player(B)?.coeurs).toBe(1);
    // B demande A, A dit la vérité : pas de cœur perdu.
    game.guessLetter(B, 'A', 1);
    out = game.answerLetter(A, false);
    expect(to(out, B)[0]).toMatchObject({ t: 'letterResult', positions: [2] });
    expect(game.player(A)?.coeurs).toBe(2);
    // A redemande M (elle se doute du mensonge) ; B ment encore : plus de cœur.
    game.guessLetter(A, 'M', 2);
    game.answerLetter(B, true);
    expect(game.player(B)?.coeurs).toBe(0);
    game.guessLetter(B, 'E', 2); game.answerLetter(A, false);
    // Troisième fois : B n'a plus de cœur. La question lui est quand même posée
    // (A ne doit pas deviner qu'il n'en reste plus), mais un « non » devient la vérité.
    out = game.guessLetter(A, 'M', 3);
    expect(to(out, B)).toEqual([{ v: 1, t: 'letterAsked', letter: 'M', coeurs: 0 }]);
    expect(to(out, A)).toEqual([{ v: 1, t: 'waitingAnswer', letter: 'M' }]);
    out = game.answerLetter(B, true);
    expect(to(out, A)[0]).toMatchObject({ t: 'letterResult', letter: 'M', positions: [1] });
    expect(game.player(B)?.lies).toEqual(['M', 'M']);
  });

  it('mentir sur une lettre absente ne coûte rien (c’est la vérité)', () => {
    const { game } = setup();
    game.guessLetter(A, 'Z', 1);
    game.answerLetter(B, true);
    expect(game.player(B)?.coeurs).toBe(2);
  });

  it('une lettre trouvée ne peut pas être redemandée', () => {
    const { game } = setup();
    game.guessLetter(A, 'S', 1); game.answerLetter(B, false);
    game.guessLetter(B, 'Z', 1); game.answerLetter(A, false);
    expect(game.guessLetter(A, 'S', 2)[0]?.msg).toMatchObject({ t: 'error', code: 'alreadyPlayed' });
  });

  it('dévoile les mensonges à la fin', () => {
    const { game } = setup();
    game.guessLetter(A, 'M', 1); game.answerLetter(B, true);
    game.guessLetter(B, 'Z', 1); game.answerLetter(A, false);
    const out = game.guessWord(A, 'maison', 2);
    expect(to(out, A)).toContainEqual({ v: 1, t: 'mensonges', yours: [], theirs: ['M'] });
    expect(to(out, B)).toContainEqual({ v: 1, t: 'mensonges', yours: ['M'], theirs: [] });
  });

  it('sans l’option, rien ne change', () => {
    const game = new Game({ code: 'KZPD', n: 6, dictionary, random: () => 0.1 });
    game.addPlayer(A, 'Léa'); game.addPlayer(B, 'Hugo'); game.setWord(A, 'ballon');
    expect(game.setWord(B, 'maison').some((o) => o.msg.t === 'coeurs')).toBe(false);
    expect(to(game.guessLetter(A, 'M', 1), A)[0]).toMatchObject({ t: 'letterResult', positions: [1] });
  });
});

describe('cœurs de mensonge : écran', () => {
  it('montre la question, compte mes mensonges, signale le mensonge démasqué et « ça chauffe »', () => {
    let v: GameView = initialView('robot', 6);
    const feed = (m: HostMessage) => { v = reduce(v, m); };
    feed({ v: 1, t: 'wordAccepted', original: 'ballon' });
    feed({ v: 1, t: 'start', yourTurn: false });
    feed({ v: 1, t: 'coeurs', each: 2 });
    expect(v.coeurs).toBe(2);
    feed({ v: 1, t: 'letterAsked', letter: 'L', coeurs: 2 });
    expect(v.question?.letter).toBe('L');
    feed({ v: 1, t: 'letterResult', by: 'opponent', letter: 'L', positions: [], seq: 1 });
    expect(v.question).toBeNull();
    expect(v.myLies).toBe(1);
    feed({ v: 1, t: 'letterResult', by: 'opponent', letter: 'L', positions: [3, 4], seq: 2 });
    expect(v.exposed).toEqual({ letter: 'L', who: 'mine' });
    feed({ v: 1, t: 'letterResult', by: 'opponent', letter: 'B', positions: [1], seq: 3 });
    feed({ v: 1, t: 'letterResult', by: 'opponent', letter: 'A', positions: [2], seq: 4 });
    expect(v.hot).toBe(true);
  });
});

describe('cœurs de mensonge : robot', () => {
  const words = dictionary.normalizedWords(6);
  it('redemande une lettre ratée quand plus aucun mot ne colle', () => {
    // Mot réel MAISON ; on lui a menti sur S.
    const k = { revealed: ['M', 'A', 'I', null, 'O', 'N'], played: ['M', 'A', 'I', 'O', 'N', 'S', 'E', 'R', 'T', 'L', 'C', 'P', 'U', 'D', 'G', 'V', 'B', 'F', 'Z'], wrongWords: [] };
    const move = chooseBotMoveWithLies('hard', k, words, seededRandom(1));
    expect(move).toEqual({ kind: 'letter', letter: 'S' });
  });

  it('une partie complète contre le robot avec les cœurs se termine', async () => {
    const brain: BotBrain = (r) => {
      return Promise.resolve(chooseBotMoveWithLies(r.level, r.knowledge, words, seededRandom(3)));
    };
    let v: GameView = initialView('robot', 6);
    let ended = false;
    const random = seededRandom(9);
    const session = new LocalSession({
      n: 6, level: 'medium', dictionary, brain, delay: () => 0, random, robotName: 'Robot', coeurs: true,
      listener: (m) => {
        v = reduce(v, m);
        if (m.t === 'end') ended = true;
        // Je réponds toujours la vérité ; à mon tour, je joue la première lettre libre ou je redemande.
        if (m.t === 'letterAsked') queueMicrotask(() => session.send({ v: 1, t: 'answerLetter', lie: false }));
      },
    });
    session.send({ v: 1, t: 'setWord', word: 'ballon' });
    const order = 'EASITNRULODCPMVQFBGHJXYZWK';
    for (let i = 0; i < 400 && !ended; i++) {
      await new Promise((r) => setTimeout(r, 2));
      if (v.phase === 'playing' && v.yourTurn && !v.waiting && !v.sending) {
        const free = [...order].find((l) => !v.me.played.includes(l)) ?? [...order].find((l) => !v.me.revealed.includes(l))!;
        v = { ...v, sending: true };
        session.send({ v: 1, t: 'guessLetter', letter: free, seq: v.nextSeq });
      }
    }
    session.close();
    expect(ended).toBe(true);
    expect(v.lies).not.toBeNull();
  });
});
