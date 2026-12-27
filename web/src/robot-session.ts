/**
 * Partie contre le robot (copie du projet d origine) :
 *  - LocalSession : l'hôte est dans la page (mode robot, sans réseau) ;
 *  - NetSession : l'hôte est le serveur, joint par WebSocket (duel).
 * Les deux reçoivent des messages client et renvoient des messages hôte du protocole.
 */
import type { Dictionary, Niveau } from '@devine-mon-mot/dict';
import {
  Game,
  RECONNECT_SECONDS,
  botDelayMs,
  botWantsToLie,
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
  /** Variante cœurs de mensonge. */
  coeurs?: boolean;
  /** Essais limités pour proposer un mot entier. */
  essais?: boolean;
  /** « 100 % français » et niveau des mots (mot du robot). */
  pur?: boolean;
  niveau?: Niveau;
}

/** Partie contre le robot : le moteur tourne dans la page, aucun réseau n'est utilisé. */
export class LocalSession implements Session {
  private readonly game: Game;
  private readonly words: string[];
  private wordsSent = false;
  private botSeq = 0;
  private wrongWords: string[] = [];
  /** Combien de fois le robot a demandé chaque lettre (pour redemander avec mesure). */
  private asked: Record<string, number> = {};
  private timer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;

  constructor(private readonly o: LocalOptions) {
    this.game = new Game({
      code: 'ROBO',
      n: o.n,
      dictionary: o.dictionary,
      random: o.random ?? Math.random,
      coeurs: o.coeurs ?? false,
      essais: o.essais ?? false,
      pur: o.pur ?? false,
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
        this.asked = {};
        this.deliver(this.game.rematch(BOT));
        return this.botChoosesWord();
      }
      case 'answerLetter':
        return this.deliver(this.game.answerLetter(ME, msg.lie));
      case 'pass':
        return this.deliver(this.game.pass(ME, msg.seq));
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
    const random = this.o.random ?? Math.random;
    // Mot du robot : du niveau choisi (mots simples, standards ou compliqués), sinon au hasard.
    const [choice] = this.o.niveau || this.o.pur ? this.o.dictionary.pick(this.o.n, 1, { niveau: this.o.niveau, pur: this.o.pur }, random) : [];
    this.deliver(this.game.setWord(BOT, choice ? choice[1] : pickBotWord(this.words, random)));
  }

  private deliver(out: Outgoing[]): void {
    for (const { to, msg } of out) {
      if (to === ME) this.emit(msg);
      else if ((msg.t === 'start' || msg.t === 'turn') && msg.yourTurn) this.scheduleBot();
      else if (msg.t === 'letterAsked') this.scheduleAnswer(msg.letter);
    }
  }

  private emit(msg: HostMessage): void {
    if (!this.closed) this.o.listener(msg);
  }

  private scheduleBot(): void {
    const delay = this.o.delay?.() ?? botDelayMs(Math.random);
    this.timer = setTimeout(() => void this.botPlays(), delay);
  }

  /** Le robot répond à la lettre demandée : vérité ou mensonge (cœurs de mensonge). */
  private scheduleAnswer(letter: string): void {
    const delay = this.o.delay?.() ?? botDelayMs(Math.random);
    this.timer = setTimeout(() => {
      const bot = this.game.player(BOT);
      const human = this.game.player(ME);
      if (!bot?.secret || !human || this.closed || !this.game.pending) return;
      const word = bot.secret.normalized;
      const positions = [...word].filter((c) => c === letter).length;
      const hiddenAfter = human.revealed.filter((r, i) => r === null && word[i] !== letter).length;
      const lie = botWantsToLie(this.o.level, positions, hiddenAfter, this.o.random ?? Math.random);
      this.deliver(this.game.answerLetter(BOT, lie));
    }, delay);
  }

  private async botPlays(): Promise<void> {
    const me = this.game.player(BOT);
    if (!me || this.closed || this.game.turn !== BOT) return;
    let move = await this.o.brain({
      level: this.o.level,
      knowledge: { revealed: me.revealed, played: me.played, wrongWords: this.wrongWords },
      ...(!this.wordsSent && { words: this.words }),
      ...(this.game.coeursStart > 0 && { lies: true, asked: { ...this.asked }, coeurs: this.game.coeursStart }),
    });
    this.wordsSent = true;
    if (this.closed || this.game.turn !== BOT) return;
    // Plus d'essai : le robot demande une lettre à la place du mot.
    if (move.kind === 'word' && this.game.essaisStart > 0 && me.essais <= 0) {
      const letters = 'EASITNRULODCPMVQFBGHJXYZWK';
      const free = [...letters].find((l) => !me.played.includes(l))
        ?? [...letters].find((l) => !me.revealed.includes(l)) ?? 'E';
      move = { kind: 'letter', letter: free };
    }
    this.botSeq++;
    if (move.kind === 'word') this.wrongWords.push(move.word);
    else this.asked[move.letter] = (this.asked[move.letter] ?? 0) + 1;
    this.deliver(
      move.kind === 'letter'
        ? this.game.guessLetter(BOT, move.letter, this.botSeq)
        : this.game.guessWord(BOT, move.word, this.botSeq),
    );
  }
}
