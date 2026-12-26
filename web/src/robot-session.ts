/**
 * Partie contre le robot (copie du projet d origine) :
 *  - LocalSession : l'hôte est dans la page (mode robot, sans réseau) ;
 *  - NetSession : l'hôte est le serveur, joint par WebSocket (duel).
 * Les deux reçoivent des messages client et renvoient des messages hôte du protocole.
 */
import type { Dictionary } from '@devine-mon-mot/dict';
import {
  Game,
  RECONNECT_SECONDS,
  botDelayMs,
  parseHostMessage,
  pickBotWord,
  serialize,
  type BotLevel,
  type BotMove,
  type ClientMessage,
  type HostMessage,
  type Outgoing,
} from '@devine-mon-mot/shared';
import type { BotRequest, BotResponse } from './robot.worker.js';

export type Listener = (msg: HostMessage) => void;

export interface Session {
  send(msg: ClientMessage): void;
  close(): void;
}

/** Calcule un coup du robot, dans un Web Worker quand c'est possible. */
export type BotBrain = (request: Omit<BotRequest, 'id'>) => Promise<BotMove>;

export function workerBrain(): BotBrain {
  const worker = new Worker(new URL('./robot.worker.ts', import.meta.url), { type: 'module' });
  let nextId = 1;
  const pending = new Map<number, (move: BotMove) => void>();
  worker.addEventListener('message', (event: MessageEvent<BotResponse>) => {
    pending.get(event.data.id)?.(event.data.move);
    pending.delete(event.data.id);
  });
  return (request) =>
    new Promise((resolve) => {
      const id = nextId++;
      pending.set(id, resolve);
      worker.postMessage({ ...request, id });
    });
}

const ME = 'moi-local-0001';
const BOT = 'robot-local-001';

export interface LocalOptions {
  n: number;
  level: BotLevel;
  dictionary: Dictionary;
  brain: BotBrain;
  listener: Listener;
  /** Délai de réflexion du robot (remplacé dans les tests). */
  delay?: () => number;
  random?: () => number;
  robotName: string;
}

/** Partie contre le robot : le moteur tourne dans la page, aucun réseau n'est utilisé. */
export class LocalSession implements Session {
  private readonly game: Game;
  private readonly words: string[];
  private wordsSent = false;
  private botSeq = 0;
  private wrongWords: string[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;

  constructor(private readonly o: LocalOptions) {
    this.game = new Game({
      code: 'ROBO',
      n: o.n,
      dictionary: o.dictionary,
      random: o.random ?? Math.random,
    });
    this.words = o.dictionary.normalizedWords(o.n);
    this.game.addPlayer(ME, 'Moi');
    this.game.addPlayer(BOT, o.robotName);
    queueMicrotask(() => {
      this.emit({ v: 1, t: 'joined', code: 'ROBO', playerId: ME, n: o.n, opponent: o.robotName });
      this.botChoosesWord();
    });
  }

  send(msg: ClientMessage): void {
    if (this.closed) return;
    switch (msg.t) {
      case 'setWord':
        return this.deliver(this.game.setWord(ME, msg.word));
      case 'guessLetter':
        return this.deliver(this.game.guessLetter(ME, msg.letter, msg.seq));
      case 'guessWord':
        return this.deliver(this.game.guessWord(ME, msg.word, msg.seq));
      case 'rematch': {
        this.deliver(this.game.rematch(ME));
        this.wrongWords = [];
        this.deliver(this.game.rematch(BOT));
        return this.botChoosesWord();
      }
      case 'leave':
        this.deliver(this.game.leave(ME));
        return this.close();
      default:
        return;
    }
  }

  close(): void {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
  }

  private botChoosesWord(): void {
    this.deliver(this.game.setWord(BOT, pickBotWord(this.words, this.o.random ?? Math.random)));
  }

  private deliver(out: Outgoing[]): void {
    for (const { to, msg } of out) {
      if (to === ME) this.emit(msg);
      else if ((msg.t === 'start' || msg.t === 'turn') && msg.yourTurn) this.scheduleBot();
    }
  }

  private emit(msg: HostMessage): void {
    if (!this.closed) this.o.listener(msg);
  }

  private scheduleBot(): void {
    const delay = this.o.delay?.() ?? botDelayMs(Math.random);
    this.timer = setTimeout(() => void this.botPlays(), delay);
  }

  private async botPlays(): Promise<void> {
    const me = this.game.player(BOT);
    if (!me || this.closed || this.game.turn !== BOT) return;
    const move = await this.o.brain({
      level: this.o.level,
      knowledge: { revealed: me.revealed, played: me.played, wrongWords: this.wrongWords },
      ...(!this.wordsSent && { words: this.words }),
    });
    this.wordsSent = true;
    if (this.closed || this.game.turn !== BOT) return;
    this.botSeq++;
    if (move.kind === 'word') this.wrongWords.push(move.word);
    this.deliver(
      move.kind === 'letter'
        ? this.game.guessLetter(BOT, move.letter, this.botSeq)
        : this.game.guessWord(BOT, move.word, this.botSeq),
    );
  }
}
