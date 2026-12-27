/**
 * Duel en ligne par Firestore. Se comporte comme LocalSession (même interface) :
 * l'écran envoie des messages client et reçoit les messages du protocole d'origine.
 */
import type { Dictionary } from '@devine-mon-mot/dict';
import { normalize } from '@devine-mon-mot/dict';
import { coeursPour, RECONNECT_SECONDS, type ClientMessage, type HostMessage } from '@devine-mon-mot/shared';
import {
  collection, doc, getDoc, onSnapshot, query, runTransaction, setDoc, updateDoc, where, writeBatch,
  type Firestore, type Unsubscribe,
} from 'firebase/firestore';
import type { Session } from '../robot-session.js';
import { answer, commitText, coupId, essaisDe, finishes, liesOf, motsRates, other, OPTIONS_PAR_DEFAUT, PASSE, replay, sha256, verify, type Coup, type GameDoc, type MySecret, type PartieOptions, type PlayerDoc, type Role } from './logic.js';

export type DuelListener = (msg: HostMessage) => void;
export interface DuelHooks { onCheat?: (name: string) => void; onProblem?: (text: string) => void; onGame?: (g: GameDoc) => void }

const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const randomCode = (random: () => number = Math.random) => Array.from({ length: 4 }, () => CODE_LETTERS[Math.floor(random() * CODE_LETTERS.length)]).join('');
const newSalt = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
const player = (uid: string, name: string, avatar?: string): PlayerDoc => ({ uid, name: name.slice(0, 20), commit: null, reveal: null, rematch: null, lastSeen: Date.now(),
  ...(avatar && avatar.length <= 16_000 && { avatar }) });

/** Mémoire du mot secret sur l'appareil (pour reprendre après une coupure). */
export interface SecretKeeper { get(key: string): string | null; set(key: string, v: string): void }

export async function createDuel(db: Firestore, uid: string, name: string, n: number, coeurs = false, options: PartieOptions = OPTIONS_PAR_DEFAUT, avatar?: string): Promise<string> {
  for (let i = 0; i < 8; i++) {
    const code = randomCode();
    const ref = doc(db, 'games', code);
    const created = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (snap.exists()) return false;
      const now = Date.now();
      const g: GameDoc = { v: 1, code, n, round: 0, status: 'waiting', host: player(uid, name, avatar), guest: null, options, members: [uid], turn: null, premier: null,
        startedAt: null, endedAt: null, winner: null, reason: null, createdAt: now, updatedAt: now, ...(coeurs && { coeurs: true }) };
      tx.set(ref, g);
      return true;
    }).catch(() => false);
    if (created) return code;
  }
  throw new Error('Impossible de créer la partie. Vérifie ta connexion Internet.');
}

export type JoinError = 'introuvable' | 'complete' | 'toi' | 'reseau';
export async function joinDuel(db: Firestore, code: string, uid: string, name: string, avatar?: string): Promise<true | JoinError> {
  const ref = doc(db, 'games', code);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return 'introuvable' as const;
      const g = snap.data() as GameDoc;
      if (g.members.includes(uid)) return true as const;
      if (g.host.uid === uid) return 'toi' as const;
      if (g.status !== 'waiting' || g.guest) return 'complete' as const;
      tx.update(ref, { guest: player(uid, name, avatar), members: [g.host.uid, uid], status: 'choosing', updatedAt: Date.now() });
      return true as const;
    });
  } catch { return 'reseau'; }
}

export class DuelSession implements Session {
  private game: GameDoc | null = null;
  private coups: Coup[] = [];
  private sent = new Set<string>();
  private unsubs: Unsubscribe[] = [];
  private closed = false;
  private busy = new Set<string>();
  private heartbeat: ReturnType<typeof setInterval>;
  private watch: ReturnType<typeof setInterval>;
  private theirSeen = { value: -1, since: Date.now() };
  private away = false;
  private verified = -1;
  private coupsRound = -1;
  role: Role | null = null;

  constructor(private readonly db: Firestore, readonly code: string, private readonly uid: string, private readonly dictionary: Dictionary,
    private readonly listener: DuelListener, private readonly keeper: SecretKeeper, private readonly hooks: DuelHooks = {}) {
    const ref = doc(db, 'games', code);
    this.unsubs.push(onSnapshot(ref, (snap) => {
      if (!snap.exists()) return this.hooks.onProblem?.('Cette partie n’existe plus.');
      this.game = snap.data() as GameDoc;
      this.role = this.game.host.uid === uid ? 'host' : 'guest';
      this.hooks.onGame?.(this.game);
      this.listenCoups();
      this.update();
    }, () => this.hooks.onProblem?.('La partie n’est plus accessible. Vérifie ta connexion.')));
    this.heartbeat = setInterval(() => this.beat(), 15_000);
    this.watch = setInterval(() => this.checkAway(), 5_000);
  }

  private listenCoups(): void {
    const g = this.game!;
    if (!g.guest || this.coupsRound === g.round) return;
    this.coupsRound = g.round;
    this.unsubs[1]?.();
    const q = query(collection(this.db, 'games', this.code, 'coups'), where('round', '==', g.round));
    this.unsubs[1] = onSnapshot(q, (snap) => {
      this.coups = snap.docs.map((d) => d.data() as Coup);
      this.update();
    }, () => {});
  }

  private secretKey(round: number) { return `duel.${this.code}.${round}.${this.uid}`; }
  private secret(round: number): MySecret | null {
    try { const s = JSON.parse(this.keeper.get(this.secretKey(round)) ?? 'null') as MySecret | null; return s?.round === round ? s : null; } catch { return null; }
  }

  private update(): void {
    const g = this.game;
    if (!g || !this.role || this.closed) return;
    const r = replay(g, this.coups, this.role, this.secret(g.round));
    // Chaque message n'est envoyé qu'une fois à l'écran.
    for (const m of r.messages) {
      if (this.sent.has(m.key)) continue;
      this.sent.add(m.key);
      this.listener(m.msg);
    }
    for (const a of r.actions) void this.act(a, g);
    if (this.queuedWord && g.status === 'choosing') { const m = this.queuedWord; this.queuedWord = null; this.send(m); }
    const mine = g[this.role];
    const theirs = g[other(this.role)];
    if (g.status === 'finished' && theirs?.reveal?.round === g.round && this.verified !== g.round && mine) void this.check(g, theirs);
    this.pendingMove = r.myTurn ? r.nextIdx : null;
    this.ask = r.ask;
    this.askCoups = this.coups;
  }
  private ask: Coup | null = null;
  private askCoups: Coup[] = [];
  private pendingMove: number | null = null;

  private async check(g: GameDoc, theirs: PlayerDoc): Promise<void> {
    this.verified = g.round;
    const rv = theirs.reveal!;
    const norm = normalize(rv.word);
    const hashOk = theirs.commit?.round === g.round && (await sha256(commitText(norm, rv.salt))) === theirs.commit.hash;
    const answersOk = verify(norm, this.coups, this.role!, g.round, g.coeurs ? coeursPour(g.n) : 0);
    const wordOk = this.dictionary.has(rv.word) && norm.length === g.n;
    // Essais limités : l'autre n'a pas pu proposer plus de mots que permis.
    const essaisOk = !essaisDe(g) || motsRates(this.coups, other(this.role!), g.round) <= essaisDe(g);
    if (!hashOk || !answersOk || !wordOk || !essaisOk) this.hooks.onCheat?.(theirs.name);
  }

  private async act(a: ReturnType<typeof replay>['actions'][number], g: GameDoc): Promise<void> {
    const key = `${a.t}:${g.round}:${'coup' in a ? a.coup.idx : ''}`;
    if (this.busy.has(key)) return;
    this.busy.add(key);
    const ref = doc(this.db, 'games', this.code);
    try {
      if (a.t === 'start') {
        await runTransaction(this.db, async (tx) => {
          const cur = (await tx.get(ref)).data() as GameDoc;
          if (cur.status !== 'choosing' || cur.round !== g.round) return;
          tx.update(ref, { status: 'playing', premier: a.premier, turn: a.premier, startedAt: Date.now(), updatedAt: Date.now() });
        });
      } else if (a.t === 'resolve') {
        const b = writeBatch(this.db);
        b.update(doc(this.db, 'games', this.code, 'coups', coupId(a.coup.round, a.coup.idx)), { result: a.result });
        b.update(ref, a.finish
          ? { status: 'finished', winner: a.coup.by, reason: 'found', turn: null, endedAt: Date.now(), updatedAt: Date.now() }
          : { turn: this.role, updatedAt: Date.now() });
        await b.commit();
      } else if (a.t === 'reveal') {
        const s = this.secret(g.round);
        if (s) await updateDoc(ref, { [`${this.role}.reveal`]: { round: g.round, word: s.original, salt: s.salt }, updatedAt: Date.now() });
      } else if (a.t === 'nextRound') {
        await runTransaction(this.db, async (tx) => {
          const cur = (await tx.get(ref)).data() as GameDoc;
          if (cur.round !== g.round || cur.status !== 'finished') return;
          tx.update(ref, { round: g.round + 1, status: 'choosing', turn: null, premier: null, startedAt: null, endedAt: null, winner: null, reason: null, updatedAt: Date.now() });
        });
      }
    } catch {
      this.busy.delete(key);
    }
  }

  /** Mot choisi avant que la partie soit prête : envoyé dès que possible. */
  private queuedWord: ClientMessage | null = null;

  send(msg: ClientMessage): void {
    const g = this.game;
    if (this.closed) return;
    if (msg.t === 'setWord' && (!g || g.status === 'waiting')) { this.queuedWord = msg; return; }
    if (!g || !this.role) return;
    const ref = doc(this.db, 'games', this.code);
    switch (msg.t) {
      case 'setWord': {
        if (g.status !== 'choosing' || g[this.role]?.commit?.round === g.round) return;
        const res = this.dictionary.validate(msg.word, g.n, { pur: g.options?.langue === 'fr-pur' });
        if (!res.ok) {
          this.listener({ v: 1, t: 'wordRejected', code: res.code === 'invalidLength' ? 'wrongLength' : res.code });
          return;
        }
        const s: MySecret = { round: g.round, original: res.original, normalized: res.normalized, salt: newSalt() };
        this.keeper.set(this.secretKey(g.round), JSON.stringify(s));
        void sha256(commitText(s.normalized, s.salt)).then((hash) =>
          updateDoc(ref, { [`${this.role}.commit`]: { round: g.round, hash }, updatedAt: Date.now() }).catch(() => this.hooks.onProblem?.('Ton mot n’a pas pu être envoyé. Vérifie ta connexion.')));
        return;
      }
      case 'pass':
      case 'guessLetter':
      case 'guessWord': {
        const idx = this.pendingMove;
        if (idx === null) return;
        this.pendingMove = null;
        if (msg.t === 'pass') {
          const c: Coup = { round: g.round, idx, by: this.role, kind: 'word', value: PASSE, result: null, at: Date.now() };
          setDoc(doc(this.db, 'games', this.code, 'coups', coupId(g.round, idx)), c).catch(() => { this.pendingMove = idx; });
          return;
        }
        const value = normalize(msg.t === 'guessLetter' ? msg.letter : msg.word.trim());
        if (msg.t === 'guessWord' && value.length !== g.n) {
          this.listener({ v: 1, t: 'error', code: 'wrongLength' });
          this.pendingMove = idx;
          return;
        }
        if (!/^[A-Z]{1,10}$/.test(value)) { this.pendingMove = idx; return; }
        if (msg.t === 'guessWord' && essaisDe(g) && motsRates(this.coups, this.role, g.round) >= essaisDe(g)) {
          this.listener({ v: 1, t: 'error', code: 'noAttempts' });
          this.pendingMove = idx;
          return;
        }
        const c: Coup = { round: g.round, idx, by: this.role, kind: msg.t === 'guessLetter' ? 'letter' : 'word', value, result: null, at: Date.now() };
        setDoc(doc(this.db, 'games', this.code, 'coups', coupId(g.round, idx)), c).catch(() => {
          this.pendingMove = idx;
          this.listener({ v: 1, t: 'error', code: 'notYourTurn' });
        });
        return;
      }
      case 'answerLetter': {
        const c = this.ask;
        const s = this.secret(g.round);
        if (!c || !s || g.status !== 'playing') return;
        this.ask = null;
        const honest = answer(s.normalized, 'letter', c.value);
        const coups = this.askCoups.filter((x) => x.round === g.round);
        // Sans cœur restant, un mensonge n'est plus possible : la vraie réponse part.
        const left = (g.coeurs ? coeursPour(g.n) : 0) - liesOf(s.normalized, coups, this.role).length;
        const result = msg.lie && left > 0 ? { positions: [] } : honest;
        void this.act({ t: 'resolve', coup: c, result, finish: finishes(g.n, coups, c, result, c.by) }, g);
        return;
      }
      case 'rematch':
        if (g.status === 'finished') void updateDoc(ref, { [`${this.role}.rematch`]: g.round, updatedAt: Date.now() }).catch(() => {});
        return;
      case 'leave': {
        if (g.status === 'waiting') void updateDoc(ref, { status: 'finished', updatedAt: Date.now() }).catch(() => {});
        else if (g.status !== 'finished' && g.guest) {
          const s = this.secret(g.round);
          void updateDoc(ref, {
            status: 'finished', winner: other(this.role), reason: 'left', turn: null, endedAt: Date.now(), updatedAt: Date.now(),
            ...(s && g[this.role]?.commit?.round === g.round ? { [`${this.role}.reveal`]: { round: g.round, word: s.original, salt: s.salt } } : {}),
          }).catch(() => {});
        }
        this.close();
        return;
      }
      default:
        return;
    }
  }

  /** Signe de vie toutes les 15 s. */
  private beat(): void {
    const g = this.game;
    if (!g || !this.role || this.closed || g.status === 'finished' || (typeof document !== 'undefined' && document.visibilityState === 'hidden')) return;
    void updateDoc(doc(this.db, 'games', this.code), { [`${this.role}.lastSeen`]: Date.now() }).catch(() => {});
  }

  /** L'autre ne donne plus signe de vie : on prévient, puis on gagne par forfait. */
  private checkAway(): void {
    const g = this.game;
    if (!g || !this.role || this.closed || !g.guest) return;
    const theirs = g[other(this.role)];
    if (!theirs) return;
    if (theirs.lastSeen !== this.theirSeen.value) {
      this.theirSeen = { value: theirs.lastSeen, since: Date.now() };
      if (this.away) { this.away = false; this.listener({ v: 1, t: 'opponentReconnected' }); }
      return;
    }
    if (g.status !== 'playing' && g.status !== 'choosing') return;
    const silent = (Date.now() - this.theirSeen.since) / 1000;
    if (!this.away && silent > 45) {
      this.away = true;
      this.listener({ v: 1, t: 'opponentDisconnected', seconds: RECONNECT_SECONDS });
    }
    if (this.away && silent > 45 + RECONNECT_SECONDS) {
      void updateDoc(doc(this.db, 'games', this.code), { status: 'finished', winner: this.role, reason: 'forfeit', turn: null, endedAt: Date.now(), updatedAt: Date.now() }).catch(() => {});
    }
  }

  close(): void {
    this.closed = true;
    for (const u of this.unsubs) u?.();
    clearInterval(this.heartbeat);
    clearInterval(this.watch);
  }
}

/** Lit une partie (options, langue) avant d'y entrer. */
export { OPTIONS_PAR_DEFAUT } from './logic.js';
/** Lit une partie (options, langue) avant d'y entrer. */
export async function readDuel(db: Firestore, code: string): Promise<GameDoc | null> {
  try { const s = await getDoc(doc(db, 'games', code)); return s.exists() ? (s.data() as GameDoc) : null; } catch { return null; }
}

export async function gameExists(db: Firestore, code: string): Promise<boolean> {
  try { return (await getDoc(doc(db, 'games', code))).exists(); } catch { return false; }
}
