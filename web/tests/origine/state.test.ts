import { describe, expect, it } from 'vitest';
import type { HostMessage } from '@devine-mon-mot/shared';
import { formatDuration, initialView, letterStatus, reduce, type GameView } from '../../src/state.js';

const play = (v: GameView, ...msgs: HostMessage[]) => msgs.reduce(reduce, v);

describe('état de l’écran de partie', () => {
  it('suit une partie complète, coup par coup', () => {
    let v = play(
      initialView('duel', 4),
      { v: 1, t: 'joined', code: 'ABCD', playerId: 'p_1', n: 4, opponent: 'Léa' },
      { v: 1, t: 'wordAccepted', original: 'fête' },
      { v: 1, t: 'opponentReady' },
      { v: 1, t: 'start', yourTurn: true },
    );
    expect(v).toMatchObject({
      phase: 'playing',
      yourTurn: true,
      myWord: 'fête',
      opponent: 'Léa',
      announce: 'À toi de jouer !',
    });

    v = play(
      v,
      { v: 1, t: 'letterResult', by: 'you', letter: 'E', positions: [2, 4], seq: 1 },
      { v: 1, t: 'turn', yourTurn: false },
    );
    expect(v.me.revealed).toEqual([null, 'E', null, 'E']);
    expect(v.nextSeq).toBe(2);
    expect(letterStatus(v.me, 'E')).toBe('found');
    expect(v.announce).toBe('Bravo, E est dans le mot ! Léa réfléchit…');

    v = play(
      v,
      { v: 1, t: 'letterResult', by: 'opponent', letter: 'Z', positions: [], seq: 1 },
      { v: 1, t: 'turn', yourTurn: true },
      { v: 1, t: 'wordResult', by: 'you', word: 'PILE', correct: false, seq: 2 },
    );
    expect(letterStatus(v.them, 'Z')).toBe('missed');
    expect(v.me.moves).toBe(2);
    expect(v.announce).toBe('Ce n’est pas PILE. Tu passes ton tour.'.replace('’', "'"));

    v = reduce(v, {
      v: 1,
      t: 'end',
      winner: 'opponent',
      reason: 'found',
      yourWord: 'fête',
      opponentWord: 'lune',
      yourMoves: 3,
      opponentMoves: 4,
      durationMs: 65_000,
    });
    expect(v.phase).toBe('finished');
    expect(v.announce).toBe('Léa a trouvé ton mot.');
  });

  it('traduit les refus et les erreurs en phrases', () => {
    const v = play(initialView('duel', 6), {
      v: 1,
      t: 'joined',
      code: 'ABCD',
      playerId: 'p_1',
      n: 6,
      opponent: 'Tom',
    });
    expect(reduce(v, { v: 1, t: 'wordRejected', code: 'wrongLength' }).wordError).toBe(
      'Ton mot doit avoir 6 lettres.',
    );
    expect(reduce(v, { v: 1, t: 'error', code: 'notYourTurn' }).error).toBe(
      "Ce n'est pas ton tour.",
    );
    // Avant le début, une partie fermée veut dire que l'autre joueur est parti.
    expect(reduce(v, { v: 1, t: 'error', code: 'gameNotFound' }).error).toMatch(
      /^Tom a quitté la partie/,
    );
    expect(
      reduce(initialView('duel', 6), { v: 1, t: 'error', code: 'gameNotFound' }).error,
    ).toMatch(/n'existe pas/);
  });

  it('rend la main au joueur quand l’hôte refuse son coup', () => {
    const playing = play(
      initialView('duel', 6),
      { v: 1, t: 'joined', code: 'ABCD', playerId: 'p_1', n: 6, opponent: 'Tom' },
      { v: 1, t: 'start', yourTurn: true },
    );
    const refused = reduce(
      { ...playing, sending: true },
      { v: 1, t: 'error', code: 'wrongLength' },
    );
    expect(refused).toMatchObject({
      yourTurn: true,
      sending: false,
      error: 'Le mot doit avoir 6 lettres.',
    });
  });

  it('repart de zéro sur un message state (revanche ou reconnexion)', () => {
    const board = { revealed: [null, null, null, null], played: [], moves: 0 };
    const v = reduce(
      { ...initialView('robot', 4), phase: 'finished', rematchSent: true },
      {
        v: 1,
        t: 'state',
        code: 'ROBO',
        n: 4,
        phase: 'choosing',
        opponent: 'Robot',
        yourTurn: false,
        yourWord: null,
        you: board,
        opponentBoard: board,
        nextSeq: 1,
      },
    );
    expect(v).toMatchObject({ phase: 'choosing', end: null, rematchSent: false, myWord: null });
  });

  it('écrit les durées simplement', () => {
    expect(formatDuration(9_400)).toBe('9 s');
    expect(formatDuration(65_000)).toBe('1 min 05 s');
  });
});
