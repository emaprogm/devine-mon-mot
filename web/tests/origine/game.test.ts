import { describe, expect, it } from 'vitest';
import { loadDictionary } from '@devine-mon-mot/dict/load';
import {
  Game,
  parseHostMessage,
  serialize,
  type HostMessage,
  type Outgoing,
} from '@devine-mon-mot/shared';

const dictionary = loadDictionary();

/** Partie à 6 lettres : A a choisi « ballon », B a choisi « maison », A commence. */
function setup(first: 'A' | 'B' = 'A') {
  let clock = 1_000;
  const game = new Game({
    code: 'KZPD',
    n: 6,
    dictionary,
    random: () => (first === 'A' ? 0.1 : 0.9),
    now: () => clock,
  });
  game.addPlayer('joueur-A1', 'Léa');
  game.addPlayer('joueur-B1', 'Hugo');
  game.setWord('joueur-A1', 'ballon');
  const out = game.setWord('joueur-B1', 'maison');
  return { game, out, tick: (ms: number) => (clock += ms) };
}

const to = (out: Outgoing[], id: string): HostMessage[] =>
  out.filter((o) => o.to === id).map((o) => o.msg);

describe('mise en place', () => {
  it('passe au choix des mots à l’arrivée du second joueur', () => {
    const game = new Game({ code: 'KZPD', n: 6, dictionary, random: () => 0 });
    game.addPlayer('joueur-A1', 'Léa');
    expect(game.phase).toBe('waiting');
    game.addPlayer('joueur-B1', 'Hugo');
    expect(game.phase).toBe('choosing');
    expect(() => game.addPlayer('joueur-C1', 'Zoé')).toThrow();
  });

  it('refuse un mot inconnu ou de mauvaise longueur sans bloquer la partie', () => {
    const game = new Game({ code: 'KZPD', n: 6, dictionary, random: () => 0 });
    game.addPlayer('joueur-A1', 'Léa');
    game.addPlayer('joueur-B1', 'Hugo');
    expect(game.setWord('joueur-A1', 'maizon')).toEqual([
      { to: 'joueur-A1', msg: { v: 1, t: 'wordRejected', code: 'unknown' } },
    ]);
    expect(game.setWord('joueur-A1', 'azertyu')[0]?.msg).toMatchObject({ code: 'wrongLength' });
    expect(game.setWord('joueur-A1', 'maison')[0]?.msg).toEqual({
      v: 1,
      t: 'wordAccepted',
      original: 'maison',
    });
  });

  it('annonce l’adversaire prêt sans révéler son mot, puis démarre', () => {
    const { game, out } = setup('B');
    expect(game.phase).toBe('playing');
    expect(to(out, 'joueur-A1')).toEqual([
      { v: 1, t: 'opponentReady' },
      { v: 1, t: 'start', yourTurn: false },
    ]);
    expect(to(out, 'joueur-B1')).toContainEqual({ v: 1, t: 'start', yourTurn: true });
  });
});

describe('coups', () => {
  it('« ballon » avec la lettre L révèle les positions 3 et 4', () => {
    const { game } = setup('B');
    const out = game.guessLetter('joueur-B1', 'L', 1);
    expect(to(out, 'joueur-B1')[0]).toEqual({
      v: 1,
      t: 'letterResult',
      by: 'you',
      letter: 'L',
      positions: [3, 4],
      seq: 1,
    });
    expect(to(out, 'joueur-A1')[0]).toMatchObject({ by: 'opponent', positions: [3, 4] });
    expect(game.player('joueur-B1')?.revealed).toEqual([null, null, 'L', 'L', null, null]);
  });

  it('une lettre ratée renvoie des positions vides', () => {
    const { game } = setup('A');
    expect(to(game.guessLetter('joueur-A1', 'Z', 1), 'joueur-A1')[0]).toMatchObject({
      positions: [],
    });
  });

  it('les accents sont ignorés : É compte comme E', () => {
    const game = new Game({ code: 'KZPD', n: 5, dictionary, random: () => 0.1 });
    game.addPlayer('joueur-A1', 'Léa');
    game.addPlayer('joueur-B1', 'Hugo');
    game.setWord('joueur-A1', 'livre');
    game.setWord('joueur-B1', 'élève');
    const out = game.guessLetter('joueur-A1', 'É', 1);
    expect(to(out, 'joueur-A1')[0]).toMatchObject({ letter: 'E', positions: [1, 3, 5] });
  });

  it('le tour passe à l’autre joueur après chaque coup', () => {
    const { game } = setup('A');
    const out = game.guessLetter('joueur-A1', 'A', 1);
    expect(to(out, 'joueur-A1')).toContainEqual({ v: 1, t: 'turn', yourTurn: false });
    expect(to(out, 'joueur-B1')).toContainEqual({ v: 1, t: 'turn', yourTurn: true });
    expect(game.turn).toBe('joueur-B1');
    game.guessLetter('joueur-B1', 'Z', 1);
    expect(game.turn).toBe('joueur-A1');
  });

  it('refuse un coup hors tour sans changer l’état', () => {
    const { game } = setup('A');
    expect(game.guessLetter('joueur-B1', 'A', 1)).toEqual([
      { to: 'joueur-B1', msg: { v: 1, t: 'error', code: 'notYourTurn' } },
    ]);
    expect(game.player('joueur-B1')?.played).toEqual([]);
    expect(game.turn).toBe('joueur-A1');
  });

  it('refuse une lettre déjà jouée', () => {
    const { game } = setup('A');
    game.guessLetter('joueur-A1', 'S', 1);
    game.guessLetter('joueur-B1', 'Z', 1);
    expect(game.guessLetter('joueur-A1', 'S', 2)).toEqual([
      { to: 'joueur-A1', msg: { v: 1, t: 'error', code: 'alreadyPlayed' } },
    ]);
    expect(game.turn).toBe('joueur-A1');
  });

  it('rejouer un coup avec le même numéro d’ordre ne change rien', () => {
    const { game } = setup('A');
    game.guessLetter('joueur-A1', 'S', 1);
    const before = JSON.stringify(game.stateFor('joueur-A1'));
    expect(game.guessLetter('joueur-A1', 'S', 1)).toEqual([]);
    expect(game.guessWord('joueur-A1', 'maison', 1)).toEqual([]);
    expect(JSON.stringify(game.stateFor('joueur-A1'))).toBe(before);
  });

  it('un mot entier faux fait perdre le tour', () => {
    const { game } = setup('A');
    const out = game.guessWord('joueur-A1', 'jardin', 1);
    expect(to(out, 'joueur-A1')).toEqual([
      { v: 1, t: 'wordResult', by: 'you', word: 'JARDIN', correct: false, seq: 1 },
      { v: 1, t: 'turn', yourTurn: false },
    ]);
  });

  it('un mot de mauvaise longueur est refusé sans perdre le tour', () => {
    const { game } = setup('A');
    expect(game.guessWord('joueur-A1', 'mai', 1)[0]?.msg).toEqual({
      v: 1,
      t: 'error',
      code: 'wrongLength',
    });
    expect(game.turn).toBe('joueur-A1');
    expect(game.player('joueur-A1')?.moves).toBe(0);
  });
});

describe('fin de partie', () => {
  it('gagne en trouvant le mot entier', () => {
    const { game, tick } = setup('A');
    tick(42_000);
    const out = game.guessWord('joueur-A1', 'Maison', 1);
    expect(game.phase).toBe('finished');
    expect(to(out, 'joueur-A1').at(-1)).toEqual({
      v: 1,
      t: 'end',
      winner: 'you',
      reason: 'found',
      yourWord: 'ballon',
      opponentWord: 'maison',
      yourMoves: 1,
      opponentMoves: 0,
      durationMs: 42_000,
    });
    expect(to(out, 'joueur-B1').at(-1)).toMatchObject({ winner: 'opponent' });
  });

  it('gagne en trouvant toutes les lettres', () => {
    const { game } = setup('A');
    const letters = ['M', 'A', 'I', 'S', 'O', 'N'];
    let last: Outgoing[] = [];
    letters.forEach((l, i) => {
      last = game.guessLetter('joueur-A1', l, i + 1);
      if (game.phase === 'playing') game.guessLetter('joueur-B1', 'ZYXWKJ'[i] as string, i + 1);
    });
    expect(game.phase).toBe('finished');
    expect(to(last, 'joueur-A1').at(-1)).toMatchObject({ t: 'end', winner: 'you', yourMoves: 6 });
  });

  it('forfait : l’autre joueur gagne', () => {
    const { game } = setup('A');
    const out = game.forfeit('joueur-A1');
    expect(to(out, 'joueur-B1')).toEqual([
      expect.objectContaining({ t: 'end', winner: 'you', reason: 'forfeit' }),
    ]);
    expect(game.winner).toBe('joueur-B1');
    expect(game.guessLetter('joueur-A1', 'A', 1)[0]?.msg).toMatchObject({ code: 'badState' });
  });

  it('quitter avant le début ferme la partie sans gagnant', () => {
    const game = new Game({ code: 'KZPD', n: 6, dictionary, random: () => 0 });
    game.addPlayer('joueur-A1', 'Léa');
    game.addPlayer('joueur-B1', 'Hugo');
    expect(game.leave('joueur-A1')).toEqual([]);
    expect(game.phase).toBe('finished');
    expect(game.winner).toBeNull();
  });

  it('revanche quand les deux joueurs la demandent', () => {
    const { game } = setup('A');
    game.guessWord('joueur-A1', 'maison', 1);
    expect(game.rematch('joueur-B1')).toEqual([
      { to: 'joueur-A1', msg: { v: 1, t: 'rematchRequested' } },
    ]);
    const out = game.rematch('joueur-A1');
    expect(game.phase).toBe('choosing');
    expect(to(out, 'joueur-A1')[0]).toMatchObject({
      t: 'state',
      phase: 'choosing',
      yourWord: null,
    });
    // Les anciens numéros d'ordre restent ignorés pendant la revanche.
    game.setWord('joueur-A1', 'jardin');
    game.setWord('joueur-B1', 'bateau');
    expect(game.player('joueur-A1')?.lastSeq).toBe(1);
  });
});

describe('anti-triche', () => {
  it('l’état envoyé à un joueur ne contient pas le mot adverse', () => {
    const { game } = setup('A');
    const json = JSON.stringify(game.stateFor('joueur-A1'));
    expect(json).toContain('ballon');
    expect(json).not.toMatch(/maison/i);
  });

  it('chaque message produit est un message valide du protocole', () => {
    const { game, out } = setup('A');
    const all = [
      ...out,
      ...game.guessLetter('joueur-A1', 'S', 1),
      ...game.guessWord('joueur-B1', 'bateau', 1),
      ...game.guessWord('joueur-A1', 'maison', 2),
    ];
    for (const { msg } of all) expect(parseHostMessage(serialize(msg)).ok).toBe(true);
    expect(parseHostMessage(serialize(game.stateFor('joueur-B1'))).ok).toBe(true);
  });
});
