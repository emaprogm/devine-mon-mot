/**
 * Duel en ligne sans serveur de jeu : la partie vit dans un document Firestore.
 * Chaque appli connaît seulement son propre mot et répond aux coups de l'autre.
 * Au début, chacun publie l'empreinte (SHA-256) de son mot ; à la fin, chacun révèle
 * son mot : l'autre appli vérifie l'empreinte et toutes les réponses données.
 *
 * Ce fichier est « pur » : il rejoue le document et la liste des coups pour en tirer
 * les messages du protocole d'origine (ceux que l'écran sait déjà afficher) et les
 * actions que cette appli doit écrire. Aucun accès réseau ici.
 */
import { normalize } from '@devine-mon-mot/dict';
import { coeursPour, essaisPour, type EndReason, type HostMessage } from '@devine-mon-mot/shared';

export type Role = 'host' | 'guest';
export const other = (r: Role): Role => (r === 'host' ? 'guest' : 'host');

export interface PlayerDoc {
  uid: string;
  name: string;
  /** Empreinte du mot pour la manche `round`. */
  commit: { round: number; hash: string } | null;
  /** Mot révélé à la fin de la manche `round`. */
  reveal: { round: number; word: string; salt: string } | null;
  /** Numéro de la manche après laquelle ce joueur demande une revanche. */
  rematch: number | null;
  /** Change à chaque signe de vie (sert seulement à voir s'il bouge encore). */
  lastSeen: number;
  /** Avatar : un emoji, ou une petite photo (image JPEG en data URL, 16 Ko au plus). */
  avatar?: string;
}

/** Langue des mots d'une partie : français (avec ou sans anglicismes), anglais, espagnol. */
export type Langue = 'fr' | 'fr-pur' | 'en' | 'es';
export type NiveauMots = 'simples' | 'standards' | 'compliques';
/** Options choisies par le créateur, montrées à celui qui rejoint. */
export interface PartieOptions {
  langue: Langue;
  niveau: NiveauMots;
  /** Temps de réflexion par coup, en secondes (0 = sans limite). */
  delai: number;
  /** Essais limités pour proposer un mot entier (absent = illimité, comme avant 1.3). */
  essais?: boolean;
  /** La voix annonce aussi les mensonges (à n'activer que si l'adversaire n'est pas à côté). */
  voixMensonges?: boolean;
}
export const OPTIONS_PAR_DEFAUT: PartieOptions = { langue: 'fr', niveau: 'standards', delai: 0, essais: true, voixMensonges: false };

/** Essais de chaque joueur pour cette partie (0 = illimité). */
export const essaisDe = (g: Pick<GameDoc, 'n' | 'options'>): number => (g.options?.essais ? essaisPour(g.n) : 0);
/** Mots entiers ratés par un joueur pendant une manche (les « temps écoulé » ne comptent pas). */
export const motsRates = (coups: readonly Coup[], by: Role, round: number): number =>
  coups.filter((c) => c.round === round && c.by === by && c.kind === 'word' && !isPasse(c) && c.result && 'correct' in c.result && !c.result.correct).length;

/** Coup « temps écoulé » : un mot d'une seule lettre, impossible pour une vraie proposition. */
export const PASSE = 'Z';
export const isPasse = (c: Pick<Coup, 'kind' | 'value'>) => c.kind === 'word' && c.value.length === 1;

export interface GameDoc {
  v: 1;
  code: string;
  n: number;
  round: number;
  status: 'waiting' | 'choosing' | 'playing' | 'finished';
  host: PlayerDoc;
  guest: PlayerDoc | null;
  members: string[];
  turn: Role | null;
  premier: Role | null;
  startedAt: number | null;
  endedAt: number | null;
  winner: Role | null;
  reason: EndReason | null;
  createdAt: number;
  updatedAt: number;
  /** Variante cœurs de mensonge (choisie par le créateur). */
  coeurs?: boolean;
  /** Langue, niveau des mots et temps de réflexion (absent = français, sans limite). */
  options?: PartieOptions;
}

export type CoupResult = { positions: number[] } | { correct: boolean };
export interface Coup {
  round: number;
  idx: number;
  by: Role;
  kind: 'letter' | 'word';
  value: string;
  result: CoupResult | null;
  at: number;
}
export const coupId = (round: number, idx: number) => `${round}-${String(idx).padStart(3, '0')}`;

export interface MySecret { round: number; original: string; normalized: string; salt: string }

export type Action =
  | { t: 'start'; premier: Role }
  | { t: 'resolve'; coup: Coup; result: CoupResult; finish: boolean }
  | { t: 'reveal' }
  | { t: 'nextRound' };

export interface Keyed { key: string; msg: HostMessage }
export interface Replay {
  messages: Keyed[];
  actions: Action[];
  /** Coup en attente de réponse (à moi de jouer impossible tant qu'il n'est pas résolu). */
  pending: Coup | null;
  nextIdx: number;
  myTurn: boolean;
  /** Cœurs de mensonge : coup de l'autre qui attend MA réponse (vérité ou mensonge). */
  ask: Coup | null;
}

/** Lettres sur lesquelles `liar` a menti : réponse « non » alors que la lettre est dans son mot. */
export function liesOf(word: string, coups: Coup[], liar: Role): string[] {
  const out: string[] = [];
  for (const c of coups) {
    if (c.by === liar || c.kind !== 'letter' || !c.result || !('positions' in c.result)) continue;
    if (c.result.positions.length === 0 && word.includes(c.value)) out.push(c.value);
  }
  return out;
}

/** Réponse honnête à un coup, à partir de mon mot (forme normalisée, A à Z). */
export function answer(word: string, kind: 'letter' | 'word', value: string): CoupResult {
  if (kind === 'word') return { correct: value === word };
  const positions: number[] = [];
  for (let i = 0; i < word.length; i++) if (word[i] === value) positions.push(i + 1);
  return { positions };
}

/** Les lettres trouvées couvrent-elles tout le mot ? (calculé à partir des réponses) */
function allFound(n: number, coups: Coup[], by: Role): boolean {
  const found = new Array<boolean>(n).fill(false);
  for (const c of coups) {
    if (c.by !== by || !c.result) continue;
    if ('positions' in c.result) for (const p of c.result.positions) found[p - 1] = true;
    if ('correct' in c.result && c.result.correct) return true;
  }
  return found.every(Boolean);
}

export function replay(g: GameDoc, allCoups: Coup[], me: Role, secret: MySecret | null, random: () => number = Math.random): Replay {
  const msgs: Keyed[] = [];
  const add = (key: string, msg: HostMessage) => msgs.push({ key, msg });
  const actions: Action[] = [];
  const them = other(me);
  const mine = g[me];
  const theirs = g[them];
  const round = g.round;
  const coups = allCoups.filter((c) => c.round === round).sort((a, b) => a.idx - b.idx);
  const name = (p: PlayerDoc | null) => p?.name ?? '';

  // Arrivée dans la partie.
  if (me === 'host') {
    add('arrivee', { v: 1, t: 'created', code: g.code, playerId: g.host.uid, n: g.n, url: '' });
    if (g.guest) add('invite', { v: 1, t: 'opponentJoined', opponent: g.guest.name });
  } else {
    add('arrivee', { v: 1, t: 'joined', code: g.code, playerId: g.guest?.uid ?? '', n: g.n, opponent: g.host.name });
  }
  if (!theirs) return { messages: msgs, actions, pending: null, nextIdx: 1, myTurn: false, ask: null };
  let ask: Coup | null = null;
  const coeurs = g.coeurs ? coeursPour(g.n) : 0;

  if (round > 0) {
    const empty = { revealed: new Array<string | null>(g.n).fill(null), played: [], moves: 0 };
    add(`manche${round}`, { v: 1, t: 'state', code: g.code, n: g.n, phase: 'choosing', opponent: name(theirs), yourTurn: false, yourWord: null, you: empty, opponentBoard: empty, nextSeq: 1 });
  }

  const myCommit = mine?.commit?.round === round;
  const theirCommit = theirs.commit?.round === round;
  if (myCommit && secret?.round === round) add(`mot${round}`, { v: 1, t: 'wordAccepted', original: secret.original });
  if (theirCommit) add(`pret${round}`, { v: 1, t: 'opponentReady' });

  if (g.status === 'choosing' && myCommit && theirCommit && me === 'host') actions.push({ t: 'start', premier: random() < 0.5 ? 'host' : 'guest' });

  let pending: Coup | null = null;
  let turn: Role | null = null;
  if (g.status === 'playing' || (g.status === 'finished' && g.premier)) {
    if (g.premier) {
      add(`debut${round}`, { v: 1, t: 'start', yourTurn: g.premier === me });
      if (coeurs) add(`coeurs${round}`, { v: 1, t: 'coeurs', each: coeurs });
      if (essaisDe(g)) add(`essais${round}`, { v: 1, t: 'essais', each: essaisDe(g) });
      turn = g.premier;
    }
    for (const c of coups) {
      if (!c.result) { pending = c; break; }
      const by = c.by === me ? 'you' : 'opponent';
      if (isPasse(c)) add(`c${round}-${c.idx}`, { v: 1, t: 'timeout', by, seq: c.idx });
      else if ('positions' in c.result) add(`c${round}-${c.idx}`, { v: 1, t: 'letterResult', by, letter: c.value, positions: c.result.positions, seq: c.idx });
      else add(`c${round}-${c.idx}`, { v: 1, t: 'wordResult', by, word: c.value, correct: c.result.correct, seq: c.idx });
      const done = allFound(g.n, coups.slice(0, coups.indexOf(c) + 1), c.by);
      if (done) break;
      turn = other(c.by);
      add(`t${round}-${c.idx}`, { v: 1, t: 'turn', yourTurn: turn === me });
    }
    // Un coup de l'autre attend ma réponse : je réponds avec mon mot.
    if (pending && pending.by === them && secret?.round === round && g.status === 'playing') {
      const left = Math.max(0, coeurs - liesOf(secret.normalized, coups, me).length);
      if (coeurs && pending.kind === 'letter') {
        // Cœurs de mensonge : la question est toujours posée au joueur, même sans cœur
        // (il ne peut alors que dire la vérité) : l'autre ne sait pas s'il en reste.
        ask = pending;
        add(`q${round}-${pending.idx}`, { v: 1, t: 'letterAsked', letter: pending.value, coeurs: left });
      } else {
        const result = answer(secret.normalized, pending.kind, pending.value);
        actions.push({ t: 'resolve', coup: pending, result, finish: finishes(g.n, coups, pending, result, them) });
      }
    }
    if (pending && pending.by === me && coeurs && pending.kind === 'letter' && g.status === 'playing') {
      add(`w${round}-${pending.idx}`, { v: 1, t: 'waitingAnswer', letter: pending.value });
    }
  }

  if (g.status === 'finished') {
    if (secret?.round === round && mine?.reveal?.round !== round && mine?.commit?.round === round) actions.push({ t: 'reveal' });
    const theirWord = theirs.reveal?.round === round ? theirs.reveal.word : null;
    const ready = theirWord !== null || g.reason !== 'found' || !theirCommit;
    if (ready && g.winner) {
      const count = (r: Role) => coups.filter((c) => c.by === r && c.result && !isPasse(c)).length;
      add(`fin${round}`, {
        v: 1, t: 'end', winner: g.winner === me ? 'you' : 'opponent', reason: g.reason ?? 'found',
        yourWord: secret?.round === round ? secret.original : '', opponentWord: theirWord ?? '',
        yourMoves: count(me), opponentMoves: count(them),
        durationMs: Math.max(0, (g.endedAt ?? 0) - (g.startedAt ?? g.endedAt ?? 0)),
      });
      if (coeurs && theirWord && secret?.round === round) {
        add(`mensonges${round}`, { v: 1, t: 'mensonges', yours: liesOf(secret.normalized, coups, me), theirs: liesOf(normalize(theirWord), coups, them) });
      }
      if (theirs.rematch === round && mine?.rematch !== round) add(`revanche${round}`, { v: 1, t: 'rematchRequested' });
    }
    if (me === 'host' && mine?.rematch === round && theirs.rematch === round) actions.push({ t: 'nextRound' });
  }

  const nextIdx = (coups.at(-1)?.idx ?? 0) + 1;
  return { messages: msgs, actions, pending, nextIdx, myTurn: g.status === 'playing' && !pending && turn === me, ask };
}

/** Ce coup, avec ce résultat, termine-t-il la manche ? */
export function finishes(n: number, coups: Coup[], pending: Coup, result: CoupResult, by: Role): boolean {
  return allFound(n, [...coups.filter((c) => c.result && c.idx < pending.idx), { ...pending, result }], by);
}


/** Vérifie, à la fin, que l'autre a dit vrai : empreinte du mot et chacune de ses réponses. */
export function verify(theirWordNormalized: string, coups: Coup[], me: Role, round: number, coeurs = 0): boolean {
  let lies = 0;
  for (const c of coups) {
    if (c.round !== round || c.by !== me || !c.result) continue;
    const honest = answer(theirWordNormalized, c.kind, c.value);
    if (JSON.stringify(honest) === JSON.stringify(c.result)) continue;
    // Seul mensonge permis : « non » à une lettre qui est dans le mot, dans la limite des cœurs.
    const lie = c.kind === 'letter' && 'positions' in c.result && c.result.positions.length === 0;
    if (!lie || ++lies > coeurs) return false;
  }
  return true;
}

export async function sha256(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export const commitText = (normalized: string, salt: string) => `${normalized}:${salt}`;
