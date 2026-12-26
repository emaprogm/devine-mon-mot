import { describe, expect, it } from 'vitest';
import { loadDictionary } from '@devine-mon-mot/dict/load';
import {
  chooseBotMove,
  filterCandidates,
  seededRandom,
  type HostMessage,
} from '@devine-mon-mot/shared';
import { LocalSession, type BotBrain } from '../../src/robot-session.js';
import { initialView, reduce, type GameView } from '../../src/state.js';

const dictionary = loadDictionary();

/** Même calcul que le Web Worker, sans Worker (Node). */
function brain(): BotBrain {
  let words: string[] = [];
  return (request) => {
    if (request.words) words = request.words;
    const candidates = request.level === 'easy' ? [] : filterCandidates(words, request.knowledge);
    return Promise.resolve(
      chooseBotMove(request.level, request.knowledge, candidates, seededRandom(7)),
    );
  };
}

function until(check: () => boolean, timeoutMs = 5000): Promise<void> {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      if (check()) return resolve();
      if (Date.now() - start > timeoutMs) return reject(new Error('délai dépassé'));
      setTimeout(tick, 1);
    };
    tick();
  });
}

describe('partie contre le robot, sans réseau', () => {
  it('se joue jusqu’au bout et propose une revanche', async () => {
    const received: HostMessage[] = [];
    let view: GameView = initialView('robot', 5);
    const session = new LocalSession({
      n: 5,
      level: 'hard',
      dictionary,
      brain: brain(),
      delay: () => 0,
      random: seededRandom(42),
      robotName: 'Robot',
      listener: (msg) => {
        received.push(msg);
        view = reduce(view, msg);
      },
    });

    await until(() => view.phase === 'choosing' && view.opponentReady);
    session.send({ v: 1, t: 'setWord', word: 'Zèbre' });
    await until(() => view.phase === 'playing');
    expect(view.myWord).toBe('zèbre');

    const order = [...'EASITNRULODCPMVQFBGHJXYZWK'];
    while (view.phase === 'playing') {
      if (view.yourTurn) {
        const letter = order.find((l) => !view.me.played.includes(l));
        if (!letter) break;
        session.send({ v: 1, t: 'guessLetter', letter, seq: view.nextSeq });
      }
      await new Promise((r) => setTimeout(r, 1));
    }
    const end = received.find((m) => m.t === 'end');
    expect(end).toBeDefined();
    if (end?.t !== 'end') return;
    expect(dictionary.has(end.opponentWord)).toBe(true);

    // Le mot du robot n'apparaît dans aucun message avant la fin.
    const beforeEnd = received
      .slice(0, received.indexOf(end))
      .map((m) => JSON.stringify(m).toLowerCase());
    expect(beforeEnd.some((raw) => raw.includes(`"${end.opponentWord.toLowerCase()}"`))).toBe(
      false,
    );

    session.send({ v: 1, t: 'rematch' });
    await until(() => view.phase === 'choosing' && view.opponentReady);
    session.close();
  });

  it('refuse un mot inconnu avec la bonne raison', async () => {
    let view: GameView = initialView('robot', 4);
    const session = new LocalSession({
      n: 4,
      level: 'easy',
      dictionary,
      brain: brain(),
      delay: () => 0,
      robotName: 'Robot',
      listener: (msg) => (view = reduce(view, msg)),
    });
    await until(() => view.phase === 'choosing');
    session.send({ v: 1, t: 'setWord', word: 'xqzw' });
    expect(view.wordError).toBe("Ce mot n'existe pas. Vérifie l'orthographe.");
    session.close();
  });
});
