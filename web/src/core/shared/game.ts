/**
 * Moteur de partie, sans réseau ni minuterie : l'hôte (serveur web, logiciel ou
 * téléphone) lui passe les actions des joueurs et envoie les messages qu'il renvoie.
 *
 * Règles (dossier de conception, partie 2) :
 *  - chaque joueur devine le mot de l'autre ; une seule action par tour ;
 *  - une lettre révèle toutes ses positions (lettres doubles comprises) ;
 *  - un mot entier faux fait perdre le tour ; un mot de mauvaise longueur est refusé
 *    sans perdre le tour ;
 *  - le tour passe à l'autre joueur après chaque coup ;
 *  - le premier qui trouve le mot de l'autre gagne ;
 *  - le mot adverse n'est envoyé que dans le message de fin.
 *
 * Variante « cœurs de mensonge » (option coeurs) : chaque joueur a 1 à 3 cœurs selon
 * la longueur du mot. Quand l'adversaire demande une lettre, le propriétaire du mot
 * répond toujours lui-même : mentir (dire « non » alors que la lettre y est) coûte un
 * cœur ; dire la vérité ne coûte rien. Sans cœur, il ne peut plus que dire la vérité,
 * mais la question lui est quand même posée : l'autre ne sait pas s'il reste des cœurs. Une lettre ratée peut être redemandée : si elle se révèle,
 * le mensonge est démasqué. Les mensonges sont dévoilés à la fin.
 */
import { normalize, type Dictionary } from '@devine-mon-mot/dict';
import type {
  BoardState,
  EndReason,
  ErrorCode,
  GamePhase,
  HostMessage,
  Side,
  StateMsg,
} from './protocol.js';
import type { Random } from './random.js';
import { coeursPour, essaisPour } from './protocol.js';

/** Un message à envoyer à un joueur précis. */
export interface Outgoing {
  to: string;
  msg: HostMessage;
}

interface Secret {
  original: string;
  normalized: string;
}

export interface PlayerState {
  id: string;
  name: string;
  secret: Secret | null;
  /** Ce que ce joueur sait du mot adverse : lettre trouvée ou null, par position. */
  revealed: (string | null)[];
  /** Lettres jouées par ce joueur, dans l'ordre. */
  played: string[];
  moves: number;
  /** Dernier numéro d'ordre accepté pour ce joueur (idempotence). */
  lastSeq: number;
  wantsRematch: boolean;
  /** Cœurs de mensonge restants. */
  coeurs: number;
  /** Lettres sur lesquelles ce joueur a menti pendant la manche. */
  lies: string[];
  /** Mots entiers que ce joueur peut encore proposer (essais limités). */
  essais: number;
}

export interface GameOptions {
  /** Variante « cœurs de mensonge ». */
  coeurs?: boolean;
  /** Essais limités : nombre de mots entiers proposables (essaisPour). */
  essais?: boolean;
  /** « 100 % français » : les mots d'origine anglaise sont refusés. */
  pur?: boolean;
  code: string;
  n: number;
  dictionary: Dictionary;
  random: Random;
  now?: () => number;
}

export class Game {
  readonly code: string;
  readonly n: number;
  readonly createdAt: number;
  phase: GamePhase = 'waiting';
  /** Identifiant du joueur dont c'est le tour, null hors partie. */
  turn: string | null = null;
  players: PlayerState[] = [];
  winner: string | null = null;
  endReason: EndReason | null = null;
  private startedAt = 0;
  /** Cœurs de chaque joueur au début d'une manche (0 = variante désactivée). */
  readonly coeursStart: number;
  /** Essais de chaque joueur au début d'une manche (0 = illimité). */
  readonly essaisStart: number;
  /** Lettre demandée qui attend la réponse du propriétaire du mot. */
  pending: { asker: string; letter: string; seq: number } | null = null;
  private readonly dictionary: Dictionary;
  private readonly pur: boolean;
  private readonly random: Random;
  private readonly now: () => number;

  constructor(options: GameOptions) {
    this.code = options.code;
    this.n = options.n;
    this.dictionary = options.dictionary;
    this.pur = options.pur ?? false;
    this.random = options.random;
    this.now = options.now ?? Date.now;
    this.createdAt = this.now();
    this.coeursStart = options.coeurs ? coeursPour(options.n) : 0;
    this.essaisStart = options.essais ? essaisPour(options.n) : 0;
  }

  /** Ajoute un joueur ; le second fait passer la partie au choix des mots. */
  addPlayer(id: string, name: string): Outgoing[] {
    if (this.players.length >= 2) throw new Error('Partie pleine');
    this.players.push(this.newPlayer(id, name));
    if (this.players.length === 2) this.phase = 'choosing';
    return [];
  }

  isFull(): boolean {
    return this.players.length === 2;
  }

  player(id: string): PlayerState | undefined {
    return this.players.find((p) => p.id === id);
  }

  opponentOf(id: string): PlayerState | undefined {
    return this.players.find((p) => p.id !== id);
  }

  /** Le joueur propose son mot secret ; l'hôte le valide dans le dictionnaire. */
  setWord(id: string, word: string): Outgoing[] {
    const me = this.player(id);
    if (!me) return [];
    if (this.phase !== 'choosing' || me.secret) return [this.error(id, 'badState')];
    const result = this.dictionary.validate(word, this.n, { pur: this.pur });
    if (!result.ok) {
      const code = result.code === 'invalidLength' ? 'wrongLength' : result.code;
      return [{ to: id, msg: { v: 1, t: 'wordRejected', code } }];
    }
    me.secret = { original: result.original, normalized: result.normalized };
    const out: Outgoing[] = [
      { to: id, msg: { v: 1, t: 'wordAccepted', original: result.original } },
    ];
    const other = this.opponentOf(id);
    if (other) out.push({ to: other.id, msg: { v: 1, t: 'opponentReady' } });
    if (this.players.every((p) => p.secret)) out.push(...this.start());
    return out;
  }

  /** Joue une lettre (déjà normalisée, A à Z). */
  guessLetter(id: string, letter: string, seq: number): Outgoing[] {
    const check = this.checkMove(id, seq);
    if (check !== true) return check;
    const me = this.player(id) as PlayerState;
    const other = this.opponentOf(id) as PlayerState;
    const target = normalize(letter);
    if (!/^[A-Z]$/.test(target)) return [this.error(id, 'badMessage')];
    // Avec les cœurs, une lettre ratée peut être redemandée (elle cachait peut-être un mensonge).
    const reask = this.coeursStart > 0 && !me.revealed.includes(target);
    if (me.played.includes(target) && !reask) return [this.error(id, 'alreadyPlayed')];
    if (this.pending) return [this.error(id, 'badState')];

    me.lastSeq = seq;
    if (this.coeursStart > 0) {
      this.pending = { asker: me.id, letter: target, seq };
      return [
        { to: other.id, msg: { v: 1, t: 'letterAsked', letter: target, coeurs: other.coeurs } },
        { to: me.id, msg: { v: 1, t: 'waitingAnswer', letter: target } },
      ];
    }
    return this.resolveLetter(me, other, target, seq, false);
  }

  /** Cœurs de mensonge : le propriétaire du mot répond à la lettre demandée. */
  answerLetter(id: string, lie: boolean): Outgoing[] {
    const p = this.pending;
    const owner = this.player(id);
    if (!p || !owner || owner.id === p.asker || this.phase !== 'playing') return [this.error(id, 'badState')];
    this.pending = null;
    return this.resolveLetter(this.player(p.asker) as PlayerState, owner, p.letter, p.seq, lie);
  }

  private resolveLetter(me: PlayerState, other: PlayerState, target: string, seq: number, lie: boolean): Outgoing[] {
    me.moves++;
    if (!me.played.includes(target)) me.played.push(target);
    const word = (other.secret as Secret).normalized;
    let positions: number[] = [];
    for (let i = 0; i < word.length; i++) if (word[i] === target) positions.push(i + 1);
    // Mentir n'est possible que si la lettre est dans le mot, et coûte un cœur.
    if (lie && positions.length > 0 && other.coeurs > 0) {
      other.coeurs--;
      other.lies.push(target);
      positions = [];
    }
    for (const pos of positions) me.revealed[pos - 1] = target;
    const out = this.toBoth(me.id, (by) => ({
      v: 1,
      t: 'letterResult',
      by,
      letter: target,
      positions,
      seq,
    }));
    if (me.revealed.every((l) => l !== null)) return [...out, ...this.finish(me.id, 'found')];
    return [...out, ...this.passTurn()];
  }

  /** Propose le mot entier : juste, la partie est gagnée ; faux, le tour est perdu. */
  guessWord(id: string, word: string, seq: number): Outgoing[] {
    const check = this.checkMove(id, seq);
    if (check !== true) return check;
    if (this.pending) return [this.error(id, 'badState')];
    const me = this.player(id) as PlayerState;
    const other = this.opponentOf(id) as PlayerState;
    const guess = normalize(word.trim());
    if (!/^[A-Z]+$/.test(guess)) return [this.error(id, 'badMessage')];
    if (guess.length !== this.n) return [this.error(id, 'wrongLength')];
    if (this.essaisStart > 0 && me.essais <= 0) return [this.error(id, 'noAttempts')];

    me.lastSeq = seq;
    me.moves++;
    const correct = guess === (other.secret as Secret).normalized;
    const out = this.toBoth(me.id, (by) => ({
      v: 1,
      t: 'wordResult',
      by,
      word: guess,
      correct,
      seq,
    }));
    if (!correct && this.essaisStart > 0) me.essais--;
    if (correct) {
      me.revealed = [...guess];
      return [...out, ...this.finish(me.id, 'found')];
    }
    return [...out, ...this.passTurn()];
  }

  /** Temps de réflexion écoulé : le joueur passe son tour (aucune lettre jouée). */
  pass(id: string, seq: number): Outgoing[] {
    const check = this.checkMove(id, seq);
    if (check !== true) return check;
    if (this.pending) return [this.error(id, 'badState')];
    const me = this.player(id) as PlayerState;
    me.lastSeq = seq;
    return [...this.toBoth(me.id, (by) => ({ v: 1, t: 'timeout', by, seq })), ...this.passTurn()];
  }

  /** Le joueur a dépassé le délai de reconnexion : l'autre gagne par forfait. */
  forfeit(id: string): Outgoing[] {
    return this.abandon(id, 'forfeit');
  }

  /** Le joueur quitte la partie en cours : l'autre gagne. */
  leave(id: string): Outgoing[] {
    return this.abandon(id, 'left');
  }

  /** Demande de revanche ; quand les deux la demandent, une nouvelle manche commence. */
  rematch(id: string): Outgoing[] {
    const me = this.player(id);
    const other = this.opponentOf(id);
    if (!me || !other || this.phase !== 'finished') return [this.error(id, 'badState')];
    me.wantsRematch = true;
    if (!other.wantsRematch) return [{ to: other.id, msg: { v: 1, t: 'rematchRequested' } }];
    for (const p of this.players) {
      Object.assign(p, {
        secret: null,
        revealed: Array<string | null>(this.n).fill(null),
        played: [],
        moves: 0,
        wantsRematch: false,
        coeurs: this.coeursStart,
        lies: [],
        essais: this.essaisStart,
      });
    }
    this.pending = null;
    this.phase = 'choosing';
    this.turn = null;
    this.winner = null;
    this.endReason = null;
    return this.players.map((p) => ({ to: p.id, msg: this.stateFor(p.id) }));
  }

  /** État de la partie vu par un joueur, sans le mot adverse avant la fin. */
  stateFor(id: string): StateMsg {
    const me = this.player(id);
    if (!me) throw new Error('Joueur inconnu');
    const other = this.opponentOf(id);
    const board = (p: PlayerState | undefined): BoardState => ({
      revealed: p ? [...p.revealed] : Array<string | null>(this.n).fill(null),
      played: p ? [...p.played] : [],
      moves: p?.moves ?? 0,
    });
    return {
      v: 1,
      t: 'state',
      code: this.code,
      n: this.n,
      phase: this.phase,
      opponent: other?.name ?? null,
      yourTurn: this.turn === id,
      yourWord: me.secret?.original ?? null,
      you: board(me),
      opponentBoard: board(other),
      nextSeq: me.lastSeq + 1,
    };
  }

  // -------------------------------------------------------------------------

  private newPlayer(id: string, name: string): PlayerState {
    return {
      id,
      name,
      secret: null,
      revealed: Array<string | null>(this.n).fill(null),
      played: [],
      moves: 0,
      lastSeq: 0,
      wantsRematch: false,
      coeurs: this.coeursStart,
      lies: [],
      essais: this.essaisStart,
    };
  }

  private start(): Outgoing[] {
    this.phase = 'playing';
    this.startedAt = this.now();
    const first = this.players[Math.floor(this.random() * 2)] as PlayerState;
    this.turn = first.id;
    const out: Outgoing[] = this.players.map((p) => ({
      to: p.id,
      msg: { v: 1, t: 'start', yourTurn: p.id === first.id },
    }));
    if (this.coeursStart > 0) for (const p of this.players) out.push({ to: p.id, msg: { v: 1, t: 'coeurs', each: this.coeursStart } });
    if (this.essaisStart > 0) for (const p of this.players) out.push({ to: p.id, msg: { v: 1, t: 'essais', each: this.essaisStart } });
    return out;
  }

  /**
   * Contrôles communs à un coup. Un numéro d'ordre déjà vu est ignoré sans réponse :
   * rejouer le même message ne change pas l'état.
   */
  private checkMove(id: string, seq: number): true | Outgoing[] {
    const me = this.player(id);
    if (!me) return [];
    if (seq <= me.lastSeq) return [];
    if (this.phase !== 'playing') return [this.error(id, 'badState')];
    if (this.turn !== id) return [this.error(id, 'notYourTurn')];
    return true;
  }

  private passTurn(): Outgoing[] {
    const next = this.opponentOf(this.turn as string) as PlayerState;
    this.turn = next.id;
    return this.players.map((p) => ({
      to: p.id,
      msg: { v: 1, t: 'turn', yourTurn: p.id === next.id },
    }));
  }

  private abandon(id: string, reason: EndReason): Outgoing[] {
    const other = this.opponentOf(id);
    if (!other || this.phase === 'finished') return [];
    if (this.phase !== 'playing') {
      // Avant le début, il n'y a ni gagnant ni mots à révéler : l'hôte ferme la partie.
      this.phase = 'finished';
      this.turn = null;
      return [];
    }
    return this.finish(other.id, reason);
  }

  private finish(winnerId: string, reason: EndReason): Outgoing[] {
    this.phase = 'finished';
    this.turn = null;
    this.pending = null;
    this.winner = winnerId;
    this.endReason = reason;
    const durationMs = Math.max(0, this.now() - this.startedAt);
    const out: Outgoing[] = this.players.map((p) => {
      const other = this.opponentOf(p.id) as PlayerState;
      return {
        to: p.id,
        msg: {
          v: 1,
          t: 'end',
          winner: p.id === winnerId ? 'you' : 'opponent',
          reason,
          yourWord: (p.secret as Secret).original,
          opponentWord: (other.secret as Secret).original,
          yourMoves: p.moves,
          opponentMoves: other.moves,
          durationMs,
        },
      };
    });
    if (this.coeursStart > 0) {
      for (const p of this.players) {
        const other = this.opponentOf(p.id) as PlayerState;
        out.push({ to: p.id, msg: { v: 1, t: 'mensonges', yours: [...p.lies], theirs: [...other.lies] } });
      }
    }
    return out;
  }

  private toBoth(actorId: string, build: (by: Side) => HostMessage): Outgoing[] {
    return this.players.map((p) => ({
      to: p.id,
      msg: build(p.id === actorId ? 'you' : 'opponent'),
    }));
  }

  private error(id: string, code: ErrorCode): Outgoing {
    return { to: id, msg: { v: 1, t: 'error', code } };
  }
}
