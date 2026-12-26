import { describe, expect, it } from 'vitest';
import { loadDictionary } from '@devine-mon-mot/dict/load';
import {
  BOT_DELAY_MAX_MS,
  BOT_DELAY_MIN_MS,
  Game,
  botDelayMs,
  chooseBotMove,
  filterCandidates,
  pickBotWord,
  seededRandom,
  type BotKnowledge,
  type BotLevel,
  type HostMessage,
  type Random,
} from '@devine-mon-mot/shared';

const dictionary = loadDictionary();

describe('filtrage des candidats', () => {
  const words = ['BALLON', 'BATEAU', 'MAISON', 'SALLON', 'BALCON'];

  it('garde les mots compatibles avec les lettres trouvées et ratées', () => {
    const k: BotKnowledge = {
      revealed: [null, null, 'L', 'L', null, null],
      played: ['L', 'S'],
      wrongWords: [],
    };
    expect(filterCandidates(words, k)).toEqual(['BALLON']);
  });

  it('exclut un mot qui aurait la lettre trouvée à une autre position', () => {
    const k: BotKnowledge = {
      revealed: [null, null, 'L', null, null, null],
      played: ['L'],
      wrongWords: [],
    };
    expect(filterCandidates(words, k)).toEqual(['BALCON']);
  });

  it('exclut les mots déjà proposés à tort', () => {
    const k: BotKnowledge = { revealed: Array(6).fill(null), played: [], wrongWords: ['MAISON'] };
    expect(filterCandidates(words, k)).not.toContain('MAISON');
  });
});

describe('choix du coup', () => {
  const empty: BotKnowledge = { revealed: Array(6).fill(null), played: [], wrongWords: [] };

  it('facile : suit les fréquences du français', () => {
    expect(chooseBotMove('easy', empty, [], () => 0.99)).toEqual({ kind: 'letter', letter: 'E' });
    expect(chooseBotMove('easy', { ...empty, played: ['E'] }, [], () => 0.99)).toEqual({
      kind: 'letter',
      letter: 'A',
    });
  });

  it('facile : environ 30 % d’erreurs volontaires', () => {
    const random = seededRandom(7);
    let off = 0;
    for (let i = 0; i < 2000; i++) {
      if (chooseBotMove('easy', empty, [], random).kind === 'letter') {
        const move = chooseBotMove('easy', empty, [], random);
        if (move.kind === 'letter' && move.letter !== 'E') off++;
      }
    }
    // 30 % de tirages au hasard, dont 1 sur 26 tombe quand même sur E.
    expect(off / 2000).toBeGreaterThan(0.24);
    expect(off / 2000).toBeLessThan(0.34);
  });

  it('propose le mot entier quand il reste un ou deux candidats', () => {
    for (const level of ['medium', 'hard'] as BotLevel[]) {
      expect(chooseBotMove(level, empty, ['BALLON'], () => 0)).toEqual({
        kind: 'word',
        word: 'BALLON',
      });
      expect(chooseBotMove(level, empty, ['BALLON', 'BALCON'], () => 0.9)).toEqual({
        kind: 'word',
        word: 'BALCON',
      });
    }
  });

  it('moyen : joue la lettre présente dans le plus de candidats', () => {
    const move = chooseBotMove('medium', empty, ['ABCDEF', 'ABCXYZ', 'QBCRST'], () => 0);
    expect(move).toEqual({ kind: 'letter', letter: 'C' });
  });

  it('difficile : joue la lettre qui répartit le mieux les candidats', () => {
    // B et C sont dans tous les mots (aucune information) ; A coupe en deux groupes.
    const move = chooseBotMove('hard', empty, ['ABCDEF', 'ABCXYZ', 'QBCRST', 'QBCUVW'], () => 0);
    expect(move.kind === 'letter' && ['A', 'Q'].includes(move.letter)).toBe(true);
  });

  it('ne rejoue jamais une lettre déjà jouée', () => {
    const k: BotKnowledge = { ...empty, played: [...'EASITNRULODCPMVQFBGHJXYZW'] };
    for (const level of ['easy', 'medium', 'hard'] as BotLevel[]) {
      expect(chooseBotMove(level, k, ['ZZZZZZ', 'YYYYYY', 'XXXXXX'], seededRandom(1))).toEqual({
        kind: 'letter',
        letter: 'K',
      });
    }
  });

  it('attend de 0,8 à 1,5 seconde avant de jouer', () => {
    const random = seededRandom(3);
    for (let i = 0; i < 500; i++) {
      const d = botDelayMs(random);
      expect(d).toBeGreaterThanOrEqual(BOT_DELAY_MIN_MS);
      expect(d).toBeLessThanOrEqual(BOT_DELAY_MAX_MS);
    }
  });
});

/** Fait jouer deux robots l'un contre l'autre dans le vrai moteur. */
function simulate(levels: readonly [BotLevel, BotLevel], n: number, random: Random) {
  const words = dictionary.normalizedWords(n);
  const game = new Game({ code: 'SIMU', n, dictionary, random });
  const bots = levels.map((level, i) => ({
    id: `robot-${i}000000`,
    level,
    secret: pickBotWord(words, random),
    wrongWords: [] as string[],
    seq: 0,
    received: [] as HostMessage[],
  }));
  for (const bot of bots) game.addPlayer(bot.id, bot.id);
  for (const bot of bots) game.setWord(bot.id, bot.secret);

  let guard = 0;
  while (game.phase === 'playing') {
    if (++guard > 200) throw new Error('Partie sans fin');
    const bot = bots.find((b) => b.id === game.turn);
    const me = game.player(game.turn ?? '');
    if (!bot || !me) throw new Error('Tour inconnu');
    const k: BotKnowledge = {
      revealed: me.revealed,
      played: me.played,
      wrongWords: bot.wrongWords,
    };
    const candidates = bot.level === 'easy' ? [] : filterCandidates(words, k);
    const move = chooseBotMove(bot.level, k, candidates, random);
    bot.seq++;
    const out =
      move.kind === 'letter'
        ? game.guessLetter(me.id, move.letter, bot.seq)
        : game.guessWord(me.id, move.word, bot.seq);
    if (move.kind === 'word') bot.wrongWords.push(move.word);
    for (const o of out) bots.find((b) => b.id === o.to)?.received.push(o.msg);
  }
  const winner = bots.find((b) => b.id === game.winner);
  if (!winner) throw new Error('Partie sans gagnant');
  return { winner, bots };
}

describe('200 parties simulées', () => {
  it('le robot difficile gagne plus souvent que le facile', () => {
    const random = seededRandom(2026);
    const wins = { easy: 0, hard: 0 };
    for (let g = 0; g < 200; g++) {
      const n = 4 + (g % 7);
      // On alterne qui est le joueur 0 ; le premier à jouer est tiré au sort par le moteur.
      const levels = g % 2 === 0 ? (['easy', 'hard'] as const) : (['hard', 'easy'] as const);
      const { winner } = simulate(levels, n, random);
      if (winner.level === 'hard') wins.hard++;
      else wins.easy++;
    }
    console.log(`Sur 200 parties : difficile ${wins.hard}, facile ${wins.easy}`);
    expect(wins.easy + wins.hard).toBe(200);
    expect(wins.hard).toBeGreaterThan(wins.easy);
  });

  it('le robot moyen gagne plus souvent que le facile', () => {
    const random = seededRandom(99);
    let medium = 0;
    for (let g = 0; g < 100; g++) {
      const { winner } = simulate(g % 2 ? ['medium', 'easy'] : ['easy', 'medium'], 6, random);
      if (winner.level === 'medium') medium++;
    }
    expect(medium).toBeGreaterThan(50);
  });

  it('aucun message ne contient le mot adverse avant la fin', () => {
    const random = seededRandom(5);
    for (let g = 0; g < 50; g++) {
      const { bots } = simulate(['hard', 'medium'], 4 + (g % 7), random);
      bots.forEach((bot) => {
        const opponentSecret = bots.find((b) => b !== bot)?.secret ?? '';
        const beforeEnd = bot.received.filter(
          (m) => m.t !== 'end' && !(m.t === 'wordResult' && m.correct),
        );
        for (const m of beforeEnd) expect(JSON.stringify(m)).not.toContain(opponentSecret);
      });
    }
  });
});
