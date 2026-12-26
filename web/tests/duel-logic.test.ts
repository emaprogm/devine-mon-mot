import { describe, expect, it } from 'vitest';
import { answer, coupId, replay, verify, type Coup, type GameDoc, type MySecret, type Role } from '../src/duel/logic.js';

const pdoc = (uid: string, name: string) => ({ uid, name, commit: null, reveal: null, rematch: null, lastSeen: 0 });
function newGame(): GameDoc {
  return { v: 1, code: 'ABCD', n: 6, round: 0, status: 'choosing', host: pdoc('h', 'Léa'), guest: pdoc('g', 'Tom'), members: ['h', 'g'],
    turn: null, premier: null, startedAt: null, endedAt: null, winner: null, reason: null, createdAt: 0, updatedAt: 0 };
}
const sec = (w: string, round = 0): MySecret => ({ round, original: w.toLowerCase(), normalized: w, salt: 's' });

/** Applique les actions des deux joueurs jusqu'à ce que plus rien ne bouge (comme Firestore). */
function settle(g: GameDoc, coups: Coup[], secrets: Record<Role, MySecret>) {
  for (let i = 0; i < 50; i++) {
    let moved = false;
    for (const me of ['host', 'guest'] as Role[]) {
      const r = replay(g, coups, me, secrets[me], () => 0.1);
      for (const a of r.actions) {
        moved = true;
        if (a.t === 'start') Object.assign(g, { status: 'playing', premier: a.premier, turn: a.premier, startedAt: 1 });
        if (a.t === 'resolve') {
          coups.find((c) => c.idx === a.coup.idx && c.round === a.coup.round)!.result = a.result;
          if (a.finish) Object.assign(g, { status: 'finished', winner: a.coup.by, reason: 'found', turn: null, endedAt: 5 });
          else g.turn = me;
        }
        if (a.t === 'reveal') g[me]!.reveal = { round: g.round, word: secrets[me].original, salt: 's' };
        if (a.t === 'nextRound') Object.assign(g, { round: g.round + 1, status: 'choosing', premier: null, turn: null, winner: null, reason: null });
      }
    }
    if (!moved) return;
  }
}
function play(g: GameDoc, coups: Coup[], by: Role, kind: 'letter' | 'word', value: string) {
  const r = replay(g, coups, by, null);
  expect(r.myTurn).toBe(true);
  coups.push({ round: g.round, idx: r.nextIdx, by, kind, value, result: null, at: 0 });
}

describe('duel en ligne : logique sans serveur', () => {
  it('une partie complète : début, coups, réponses honnêtes, fin et mots révélés', () => {
    const g = newGame();
    const coups: Coup[] = [];
    const secrets = { host: sec('BALLON'), guest: sec('MAISON') };
    g.host.commit = { round: 0, hash: 'x' };
    g.guest!.commit = { round: 0, hash: 'y' };
    settle(g, coups, secrets);
    expect(g.status).toBe('playing');
    expect(g.premier).toBe('host');
    play(g, coups, 'host', 'letter', 'A'); settle(g, coups, secrets);
    expect(coups[0].result).toEqual({ positions: [2] });
    expect(g.turn).toBe('guest');
    play(g, coups, 'guest', 'letter', 'L'); settle(g, coups, secrets);
    expect(coups[1].result).toEqual({ positions: [3, 4] });
    play(g, coups, 'host', 'word', 'MAISON'); settle(g, coups, secrets);
    expect(g.status).toBe('finished');
    expect(g.winner).toBe('host');
    expect(g.host.reveal?.word).toBe('ballon');
    expect(g.guest!.reveal?.word).toBe('maison');
    const hostView = replay(g, coups, 'host', secrets.host).messages.map((m) => m.msg.t);
    expect(hostView).toEqual(['created', 'opponentJoined', 'wordAccepted', 'opponentReady', 'start', 'letterResult', 'turn', 'letterResult', 'turn', 'wordResult', 'end']);
    const end = replay(g, coups, 'guest', secrets.guest).messages.at(-1)!.msg;
    expect(end).toMatchObject({ t: 'end', winner: 'opponent', reason: 'found', opponentWord: 'ballon', yourWord: 'maison', yourMoves: 1, opponentMoves: 2 });
    expect(verify('MAISON', coups, 'host', 0)).toBe(true);
    expect(verify('BALLON', coups, 'guest', 0)).toBe(true);
  });

  it('trouver toutes les lettres gagne la partie', () => {
    const g = newGame(); g.n = 4;
    const coups: Coup[] = [];
    const secrets = { host: sec('LOUP'), guest: sec('ALLO') };
    g.host.commit = { round: 0, hash: 'x' }; g.guest!.commit = { round: 0, hash: 'y' };
    settle(g, coups, secrets);
    for (const [h, gu] of [['A', 'E'], ['L', 'I'], ['O', 'U']]) {
      play(g, coups, 'host', 'letter', h); settle(g, coups, secrets);
      if (g.status === 'finished') break;
      play(g, coups, 'guest', 'letter', gu); settle(g, coups, secrets);
    }
    expect(g.status).toBe('finished');
    expect(g.winner).toBe('host');
  });

  it('une réponse mensongère est repérée à la fin', () => {
    const coups: Coup[] = [{ round: 0, idx: 1, by: 'host', kind: 'letter', value: 'A', result: { positions: [] }, at: 0 }];
    expect(verify('MAISON', coups, 'host', 0)).toBe(false);
    expect(verify('BOULON', coups, 'host', 0)).toBe(true);
  });

  it('pas deux coups à la fois : un coup sans réponse bloque le tour', () => {
    const g = newGame(); Object.assign(g, { status: 'playing', premier: 'host', turn: 'host' });
    g.host.commit = { round: 0, hash: 'x' }; g.guest!.commit = { round: 0, hash: 'y' };
    const coups: Coup[] = [{ round: 0, idx: 1, by: 'host', kind: 'letter', value: 'A', result: null, at: 0 }];
    expect(replay(g, coups, 'host', null).myTurn).toBe(false);
    expect(replay(g, coups, 'guest', null).myTurn).toBe(false);
    expect(coupId(2, 7)).toBe('2-007');
    expect(answer('ALLO', 'letter', 'L')).toEqual({ positions: [2, 3] });
  });

  it('revanche : nouvelle manche quand les deux la demandent', () => {
    const g = newGame(); Object.assign(g, { status: 'finished', winner: 'host', reason: 'found', premier: 'host' });
    g.host.rematch = 0;
    const secrets = { host: sec('BALLON'), guest: sec('MAISON') };
    const guestMsgs = replay(g, [], 'guest', secrets.guest).messages.map((m) => m.key);
    expect(guestMsgs).toContain('revanche0');
    g.guest!.rematch = 0;
    settle(g, [], secrets);
    expect(g.round).toBe(1);
    expect(g.status).toBe('choosing');
    expect(replay(g, [], 'guest', null).messages.map((m) => m.msg.t)).toEqual(['joined', 'state']);
  });
});
