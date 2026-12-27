/**
 * Protocole commun de Devine mon mot (version 1).
 *
 * Chaque message est un objet JSON envoyé dans une trame texte WebSocket,
 * avec le champ "v" (version du protocole, toujours 1) et le champ "t" (type).
 * La description complète est dans shared/PROTOCOL.md ; les exemples de
 * shared/examples servent de jeu de test aux trois versions (web, Rust, Dart).
 */

export const PROTOCOL_VERSION = 1;

/** Taille maximale d'un message, en octets UTF-8. */
export const MAX_MESSAGE_BYTES = 1024;
/** Nombre maximal de messages par seconde et par connexion. */
export const MAX_MESSAGES_PER_SECOND = 20;
/** Délai de reconnexion avant forfait, en secondes. */
export const RECONNECT_SECONDS = 60;

export const MIN_WORD_LENGTH = 4;
export const MAX_WORD_LENGTH = 10;
export const MAX_NAME_LENGTH = 20;
export const MAX_SEQ = 10_000;

/** Cœurs de mensonge selon la longueur du mot : 4–5 lettres → 1, 6 → 2, 7 et plus → 3. */
export function coeursPour(n: number): number {
  return n <= 5 ? 1 : n === 6 ? 2 : 3;
}

/**
 * Essais limités : nombre de mots entiers qu'on peut proposer selon la longueur du mot :
 * 4–5 lettres → 2, 6 → 3, 7 et plus → 4. Ensuite, on ne peut plus que demander des lettres.
 */
export function essaisPour(n: number): number {
  return n <= 5 ? 2 : n === 6 ? 3 : 4;
}

/** Qui a fait un coup ou gagné, vu par le destinataire du message. */
export type Side = 'you' | 'opponent';

/** Codes d'erreur que l'hôte peut renvoyer dans un message "error". */
export const ERROR_CODES = [
  'badMessage',
  'tooLarge',
  'rateLimited',
  'unknownType',
  'gameNotFound',
  'gameFull',
  'badState',
  'notYourTurn',
  'alreadyPlayed',
  'wrongLength',
  'reconnectExpired',
  'serverBusy',
  'noAttempts',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

/** Codes de refus d'un mot secret (mêmes codes que le dictionnaire). */
export const WORD_REJECT_CODES = [
  'empty',
  'notLetters',
  'ligature',
  'wrongLength',
  'unknown',
  'anglicism',
] as const;
export type WordRejectCode = (typeof WORD_REJECT_CODES)[number];

export const END_REASONS = ['found', 'forfeit', 'left'] as const;
export type EndReason = (typeof END_REASONS)[number];

// ---------------------------------------------------------------------------
// Messages du client vers l'hôte
// ---------------------------------------------------------------------------

/** Créer une partie de n lettres. */
export interface CreateMsg {
  v: 1;
  t: 'create';
  n: number;
  name: string;
}
/** Rejoindre une partie avec son code à 4 lettres. */
export interface JoinMsg {
  v: 1;
  t: 'join';
  code: string;
  name: string;
}
/** Revenir dans une partie après une coupure, avec le playerId gardé localement. */
export interface RejoinMsg {
  v: 1;
  t: 'rejoin';
  code: string;
  playerId: string;
}
/** Envoyer son mot secret (l'hôte le valide dans le dictionnaire). */
export interface SetWordMsg {
  v: 1;
  t: 'setWord';
  word: string;
}
/** Jouer une lettre. seq rend le coup idempotent. */
export interface GuessLetterMsg {
  v: 1;
  t: 'guessLetter';
  letter: string;
  seq: number;
}
/** Proposer le mot entier. seq rend le coup idempotent. */
export interface GuessWordMsg {
  v: 1;
  t: 'guessWord';
  word: string;
  seq: number;
}
/** Demander une revanche après la fin. */
export interface RematchMsg {
  v: 1;
  t: 'rematch';
}
/** Quitter la partie. */
export interface LeaveMsg {
  v: 1;
  t: 'leave';
}
export interface PingMsg {
  v: 1;
  t: 'ping';
}
/** Cœurs de mensonge : réponse du propriétaire du mot à une lettre demandée (lie = mentir). */
export interface AnswerLetterMsg {
  v: 1;
  t: 'answerLetter';
  lie: boolean;
}

/** Temps de réflexion écoulé : le joueur passe son tour. */
export interface PassMsg {
  v: 1;
  t: 'pass';
  seq: number;
}

export type ClientMessage =
  | CreateMsg
  | JoinMsg
  | RejoinMsg
  | SetWordMsg
  | GuessLetterMsg
  | GuessWordMsg
  | RematchMsg
  | LeaveMsg
  | PingMsg
  | AnswerLetterMsg
  | PassMsg;

// ---------------------------------------------------------------------------
// Messages de l'hôte vers le client
// ---------------------------------------------------------------------------

/** Partie créée : code, identifiant du créateur, adresse à partager. */
export interface CreatedMsg {
  v: 1;
  t: 'created';
  code: string;
  playerId: string;
  n: number;
  url: string;
}
/** Partie rejointe : identifiant de l'invité, nom du créateur. */
export interface JoinedMsg {
  v: 1;
  t: 'joined';
  code: string;
  playerId: string;
  n: number;
  opponent: string;
}
/** Envoyé au créateur quand l'invité arrive. */
export interface OpponentJoinedMsg {
  v: 1;
  t: 'opponentJoined';
  opponent: string;
}
/** Mot secret accepté ; original est l'orthographe gardée pour la fin. */
export interface WordAcceptedMsg {
  v: 1;
  t: 'wordAccepted';
  original: string;
}
/** Mot secret refusé, avec la raison. */
export interface WordRejectedMsg {
  v: 1;
  t: 'wordRejected';
  code: WordRejectCode;
}
/** L'adversaire a validé son mot (sans le révéler). */
export interface OpponentReadyMsg {
  v: 1;
  t: 'opponentReady';
}
/** Début de la partie : qui commence. */
export interface StartMsg {
  v: 1;
  t: 'start';
  yourTurn: boolean;
}
/** Résultat d'une lettre : positions trouvées (à partir de 1), vide si ratée. */
export interface LetterResultMsg {
  v: 1;
  t: 'letterResult';
  by: Side;
  letter: string;
  positions: number[];
  seq: number;
}
/** Résultat d'une proposition de mot entier. */
export interface WordResultMsg {
  v: 1;
  t: 'wordResult';
  by: Side;
  word: string;
  correct: boolean;
  seq: number;
}
/** Le tour change. */
export interface TurnMsg {
  v: 1;
  t: 'turn';
  yourTurn: boolean;
}
/** Fin de partie : seul message qui révèle le mot adverse. */
export interface EndMsg {
  v: 1;
  t: 'end';
  winner: Side;
  reason: EndReason;
  yourWord: string;
  opponentWord: string;
  yourMoves: number;
  opponentMoves: number;
  durationMs: number;
}
/** L'adversaire est déconnecté : il a `seconds` secondes pour revenir. */
export interface OpponentDisconnectedMsg {
  v: 1;
  t: 'opponentDisconnected';
  seconds: number;
}
export interface OpponentReconnectedMsg {
  v: 1;
  t: 'opponentReconnected';
}
/** L'adversaire demande une revanche. */
export interface RematchRequestedMsg {
  v: 1;
  t: 'rematchRequested';
}

/** État de la partie, envoyé après "rejoin" pour reprendre l'affichage. */
export type GamePhase = 'waiting' | 'choosing' | 'playing' | 'finished';
export interface BoardState {
  /** Lettres trouvées par position (null si encore cachée). */
  revealed: (string | null)[];
  /** Lettres jouées, dans l'ordre. */
  played: string[];
  moves: number;
}
export interface StateMsg {
  v: 1;
  t: 'state';
  code: string;
  n: number;
  phase: GamePhase;
  opponent: string | null;
  yourTurn: boolean;
  /** Son propre mot secret, s'il a été validé. */
  yourWord: string | null;
  /** Ce que je sais du mot adverse. */
  you: BoardState;
  /** Ce que l'adversaire sait de mon mot. */
  opponentBoard: BoardState;
  /** Prochain numéro d'ordre attendu pour mes coups. */
  nextSeq: number;
}
/** Cœurs de mensonge : nombre de cœurs de chaque joueur pour cette manche (envoyé après "start"). */
export interface CoeursMsg {
  v: 1;
  t: 'coeurs';
  each: number;
}
/** Essais limités : nombre de mots entiers que chaque joueur peut proposer (envoyé après "start"). */
export interface EssaisMsg {
  v: 1;
  t: 'essais';
  each: number;
}
/** Cœurs de mensonge : l'adversaire demande une lettre ; à toi de répondre (coeurs = cœurs restants). */
export interface LetterAskedMsg {
  v: 1;
  t: 'letterAsked';
  letter: string;
  coeurs: number;
}
/** Cœurs de mensonge : ta lettre attend la réponse de l'adversaire. */
export interface WaitingAnswerMsg {
  v: 1;
  t: 'waitingAnswer';
  letter: string;
}
/** Cœurs de mensonge : les mensonges de la manche, révélés après "end". */
export interface MensongesMsg {
  v: 1;
  t: 'mensonges';
  yours: string[];
  theirs: string[];
}
export interface ErrorMsg {
  v: 1;
  t: 'error';
  code: ErrorCode;
}
export interface PongMsg {
  v: 1;
  t: 'pong';
}

/** Un joueur a laissé passer son temps de réflexion : il passe son tour. */
export interface TimeoutMsg {
  v: 1;
  t: 'timeout';
  by: Side;
  seq: number;
}

export type HostMessage =
  | CreatedMsg
  | JoinedMsg
  | OpponentJoinedMsg
  | WordAcceptedMsg
  | WordRejectedMsg
  | OpponentReadyMsg
  | StartMsg
  | LetterResultMsg
  | WordResultMsg
  | TurnMsg
  | EndMsg
  | OpponentDisconnectedMsg
  | OpponentReconnectedMsg
  | RematchRequestedMsg
  | StateMsg
  | ErrorMsg
  | PongMsg
  | CoeursMsg
  | EssaisMsg
  | LetterAskedMsg
  | WaitingAnswerMsg
  | MensongesMsg
  | TimeoutMsg;

export type Message = ClientMessage | HostMessage;
export type MessageType = Message['t'];
