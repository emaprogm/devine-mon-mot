import {
  END_REASONS,
  ERROR_CODES,
  MAX_MESSAGE_BYTES,
  MAX_NAME_LENGTH,
  MAX_SEQ,
  MAX_WORD_LENGTH,
  MIN_WORD_LENGTH,
  PROTOCOL_VERSION,
  RECONNECT_SECONDS,
  WORD_REJECT_CODES,
  type ClientMessage,
  type HostMessage,
  type Message,
  type MessageType,
} from './protocol.js';

/** Raison du refus d'un message reçu ; l'hôte la renvoie dans un message "error". */
export type ParseError = 'tooLarge' | 'badMessage' | 'unknownType';

export type ParseResult<M> = { ok: true; msg: M } | { ok: false; error: ParseError };

type Check = (value: unknown) => boolean;

/** Longueur en caractères visibles (points de code), pas en unités UTF-16. */
const codePoints = (s: string): number => [...s].length;
const isInt =
  (min: number, max: number): Check =>
  (v) =>
    typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const isOneOf =
  (values: readonly string[]): Check =>
  (v) =>
    typeof v === 'string' && values.includes(v);
const isBool: Check = (v) => typeof v === 'boolean';
const matches =
  (re: RegExp): Check =>
  (v) =>
    typeof v === 'string' && re.test(v);
const isText =
  (max: number): Check =>
  (v) =>
    typeof v === 'string' &&
    v.trim().length > 0 &&
    codePoints(v) <= max &&
    // Pas de caractères de contrôle (retours à la ligne, tabulations, etc.)
    // ni d'inversion du sens d'écriture, qui permettrait de maquiller un nom.
    !/[\p{Cc}\u202A-\u202E\u2066-\u2069]/u.test(v);
const nullable =
  (check: Check): Check =>
  (v) =>
    v === null || check(v);

const isLetter = matches(/^[A-Z]$/);
const isCode = matches(/^[A-Z]{4}$/);
const isPlayerId = matches(/^[A-Za-z0-9_-]{8,64}$/);
const isName = isText(MAX_NAME_LENGTH);
/** Mot saisi ou affiché : la validation fine (dictionnaire) est faite par l'hôte. */
const isWordText = isText(MAX_WORD_LENGTH * 4);
const isN = isInt(MIN_WORD_LENGTH, MAX_WORD_LENGTH);
const isSeq = isInt(1, MAX_SEQ);
const isCount = isInt(0, MAX_SEQ);
const isSide = isOneOf(['you', 'opponent']);

const isPositions: Check = (v) =>
  Array.isArray(v) &&
  v.length <= MAX_WORD_LENGTH &&
  v.every(isInt(1, MAX_WORD_LENGTH)) &&
  v.every((p: number, i) => i === 0 || p > (v[i - 1] as number));

const isLetters: Check = (v) => Array.isArray(v) && v.length <= 3 && v.every(isLetter);

const isBoard: Check = (v) => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const b = v as Record<string, unknown>;
  if (Object.keys(b).length !== 3) return false;
  const { revealed, played, moves } = b;
  return (
    Array.isArray(revealed) &&
    revealed.length >= MIN_WORD_LENGTH &&
    revealed.length <= MAX_WORD_LENGTH &&
    revealed.every(nullable(isLetter)) &&
    Array.isArray(played) &&
    played.length <= 26 &&
    played.every(isLetter) &&
    new Set(played).size === played.length &&
    isCount(moves)
  );
};

/** Champs attendus pour chaque type de message (en plus de "v" et "t"). */
const CLIENT_SCHEMAS = {
  create: { n: isN, name: isName },
  join: { code: isCode, name: isName },
  rejoin: { code: isCode, playerId: isPlayerId },
  setWord: { word: isWordText },
  guessLetter: { letter: isLetter, seq: isSeq },
  guessWord: { word: isWordText, seq: isSeq },
  rematch: {},
  leave: {},
  ping: {},
  answerLetter: { lie: isBool },
  pass: { seq: isSeq },
} satisfies Record<ClientMessage['t'], Record<string, Check>>;

const HOST_SCHEMAS = {
  created: { code: isCode, playerId: isPlayerId, n: isN, url: isText(200) },
  joined: { code: isCode, playerId: isPlayerId, n: isN, opponent: isName },
  opponentJoined: { opponent: isName },
  wordAccepted: { original: isWordText },
  wordRejected: { code: isOneOf(WORD_REJECT_CODES) },
  opponentReady: {},
  start: { yourTurn: isBool },
  letterResult: { by: isSide, letter: isLetter, positions: isPositions, seq: isSeq },
  wordResult: { by: isSide, word: isWordText, correct: isBool, seq: isSeq },
  turn: { yourTurn: isBool },
  end: {
    winner: isSide,
    reason: isOneOf(END_REASONS),
    yourWord: isWordText,
    opponentWord: isWordText,
    yourMoves: isCount,
    opponentMoves: isCount,
    durationMs: isInt(0, Number.MAX_SAFE_INTEGER),
  },
  opponentDisconnected: { seconds: isInt(0, RECONNECT_SECONDS) },
  opponentReconnected: {},
  rematchRequested: {},
  state: {
    code: isCode,
    n: isN,
    phase: isOneOf(['waiting', 'choosing', 'playing', 'finished']),
    opponent: nullable(isName),
    yourTurn: isBool,
    yourWord: nullable(isWordText),
    you: isBoard,
    opponentBoard: isBoard,
    nextSeq: isInt(1, MAX_SEQ + 1),
  },
  error: { code: isOneOf(ERROR_CODES) },
  pong: {},
  coeurs: { each: isInt(0, 3) },
  essais: { each: isInt(0, 10) },
  letterAsked: { letter: isLetter, coeurs: isInt(0, 3) },
  waitingAnswer: { letter: isLetter },
  mensonges: { yours: isLetters, theirs: isLetters },
  timeout: { by: isSide, seq: isSeq },
} satisfies Record<HostMessage['t'], Record<string, Check>>;

const SCHEMAS: Record<string, Record<string, Check>> = { ...CLIENT_SCHEMAS, ...HOST_SCHEMAS };

export const CLIENT_TYPES = Object.keys(CLIENT_SCHEMAS) as ClientMessage['t'][];
export const HOST_TYPES = Object.keys(HOST_SCHEMAS) as HostMessage['t'][];

const encoder = new TextEncoder();
const byteLength = (s: string): number => encoder.encode(s).length;

/**
 * Vérifie la forme d'un objet déjà décodé : version, type connu parmi `allowed`,
 * présence et validité de chaque champ, aucun champ en trop.
 */
export function checkMessage(value: unknown, allowed: readonly string[]): ParseError | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return 'badMessage';
  const obj = value as Record<string, unknown>;
  if (obj.v !== PROTOCOL_VERSION) return 'badMessage';
  if (typeof obj.t !== 'string') return 'badMessage';
  if (!allowed.includes(obj.t)) return 'unknownType';
  const schema = SCHEMAS[obj.t];
  if (!schema) return 'unknownType';
  const keys = Object.keys(obj).filter((k) => k !== 'v' && k !== 't');
  if (keys.length !== Object.keys(schema).length) return 'badMessage';
  for (const key of keys) {
    const check = schema[key];
    if (!check || !check(obj[key])) return 'badMessage';
  }
  return null;
}

function parseWith<M>(raw: string, allowed: readonly string[]): ParseResult<M> {
  if (byteLength(raw) > MAX_MESSAGE_BYTES) return { ok: false, error: 'tooLarge' };
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'badMessage' };
  }
  const error = checkMessage(value, allowed);
  return error ? { ok: false, error } : { ok: true, msg: value as M };
}

/** Décode un message reçu par l'hôte (seuls les types client sont admis). */
export function parseClientMessage(raw: string): ParseResult<ClientMessage> {
  return parseWith(raw, CLIENT_TYPES);
}

/** Décode un message reçu par un client (seuls les types hôte sont admis). */
export function parseHostMessage(raw: string): ParseResult<HostMessage> {
  return parseWith(raw, HOST_TYPES);
}

/** Encode un message ; refuse un message invalide ou de plus de 1 Ko. */
export function serialize(msg: Message): string {
  const error = checkMessage(msg, [...CLIENT_TYPES, ...HOST_TYPES]);
  if (error) throw new Error(`Message invalide (${error}) : ${(msg as { t: MessageType }).t}`);
  const raw = JSON.stringify(msg);
  if (byteLength(raw) > MAX_MESSAGE_BYTES) throw new Error(`Message trop gros : ${msg.t}`);
  return raw;
}
