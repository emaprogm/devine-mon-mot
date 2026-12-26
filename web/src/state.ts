/**
 * État de l'écran de partie, calculé uniquement à partir des messages de l'hôte.
 * Le même état sert au mode robot (hôte local) et au duel (serveur), ce qui garde
 * une seule interface pour les deux.
 */
import type { EndMsg, ErrorCode, HostMessage, WordRejectCode } from '@devine-mon-mot/shared';
import { t } from './i18n.js';

export type Mode = 'robot' | 'duel';
export type Phase = 'waiting' | 'choosing' | 'playing' | 'finished';

export interface Board {
  /** Lettre trouvée ou null, par position. */
  revealed: (string | null)[];
  played: string[];
  moves: number;
}

export interface GameView {
  mode: Mode;
  phase: Phase;
  code: string | null;
  url: string | null;
  n: number;
  opponent: string | null;
  myWord: string | null;
  wordError: string | null;
  opponentReady: boolean;
  yourTurn: boolean;
  /** Ce que je sais du mot adverse. */
  me: Board;
  /** Ce que l'adversaire sait de mon mot. */
  them: Board;
  nextSeq: number;
  /** Dernière annonce, lue par les lecteurs d'écran (zone aria-live). */
  announce: string;
  /** Erreur à afficher, effacée au message suivant. */
  error: string | null;
  end: EndMsg | null;
  rematchAsked: boolean;
  rematchSent: boolean;
  opponentAway: number | null;
  /** Un coup est parti et attend la réponse de l'hôte : on bloque un second envoi. */
  sending: boolean;
  /** Secondes restantes pour retrouver la connexion au serveur, ou null si elle va bien. */
  reconnecting: number | null;
}

const emptyBoard = (n: number): Board => ({
  revealed: Array<string | null>(n).fill(null),
  played: [],
  moves: 0,
});

export function initialView(mode: Mode, n: number): GameView {
  return {
    mode,
    phase: 'waiting',
    code: null,
    url: null,
    n,
    opponent: null,
    myWord: null,
    wordError: null,
    opponentReady: false,
    yourTurn: false,
    me: emptyBoard(n),
    them: emptyBoard(n),
    nextSeq: 1,
    announce: '',
    error: null,
    end: null,
    rematchAsked: false,
    rematchSent: false,
    opponentAway: null,
    sending: false,
    reconnecting: null,
  };
}

/** Lettres trouvées et ratées d'un tableau. */
export function letterStatus(board: Board, letter: string): 'found' | 'missed' | 'unplayed' {
  if (!board.played.includes(letter)) return 'unplayed';
  return board.revealed.includes(letter) ? 'found' : 'missed';
}

const name = (v: GameView) => v.opponent ?? t('robot.name');

const wordErrorText = (code: WordRejectCode, n: number): string => t(`word.${code}`, { n });

const errorText = (code: ErrorCode, n: number): string =>
  code === 'wrongLength' ? t('play.wordLength', { n }) : t(`error.${code}`);

export function reduce(v: GameView, msg: HostMessage): GameView {
  const next: GameView = { ...v, error: null, sending: false };
  switch (msg.t) {
    case 'created':
      return { ...next, code: msg.code, url: msg.url, n: msg.n, phase: 'waiting' };
    case 'joined':
      return { ...next, code: msg.code, n: msg.n, opponent: msg.opponent, phase: 'choosing' };
    case 'opponentJoined':
      return { ...next, opponent: msg.opponent, phase: 'choosing' };
    case 'wordAccepted':
      return { ...next, myWord: msg.original, wordError: null };
    case 'wordRejected':
      return { ...next, wordError: wordErrorText(msg.code, v.n) };
    case 'opponentReady':
      return {
        ...next,
        opponentReady: true,
        announce: t('choose.opponentReady', { name: name(v) }),
      };
    case 'start':
      return {
        ...next,
        phase: 'playing',
        yourTurn: msg.yourTurn,
        me: emptyBoard(v.n),
        them: emptyBoard(v.n),
        announce: msg.yourTurn ? t('play.yourTurn') : t('play.theirTurn', { name: name(v) }),
      };
    case 'letterResult': {
      const mine = msg.by === 'you';
      const board = mine ? v.me : v.them;
      const revealed = [...board.revealed];
      for (const p of msg.positions) revealed[p - 1] = msg.letter;
      const updated: Board = {
        revealed,
        played: [...board.played, msg.letter],
        moves: board.moves + 1,
      };
      const hit = msg.positions.length > 0;
      const announce = mine
        ? t(hit ? 'play.youFound' : 'play.youMissed', { letter: msg.letter })
        : t(hit ? 'play.theyFound' : 'play.theyMissed', { name: name(v), letter: msg.letter });
      return {
        ...next,
        ...(mine ? { me: updated, nextSeq: msg.seq + 1 } : { them: updated }),
        announce,
      };
    }
    case 'wordResult': {
      const mine = msg.by === 'you';
      const board = mine ? v.me : v.them;
      const updated: Board = {
        ...board,
        revealed: msg.correct ? [...msg.word] : board.revealed,
        moves: board.moves + 1,
      };
      const announce = msg.correct
        ? ''
        : mine
          ? t('play.youWrongWord', { word: msg.word })
          : t('play.theyWrongWord', { name: name(v), word: msg.word });
      return {
        ...next,
        ...(mine ? { me: updated, nextSeq: msg.seq + 1 } : { them: updated }),
        announce: announce || v.announce,
      };
    }
    case 'turn':
      return {
        ...next,
        yourTurn: msg.yourTurn,
        announce:
          `${v.announce} ${msg.yourTurn ? t('play.yourTurn') : t('play.theirTurn', { name: name(v) })}`.trim(),
      };
    case 'end':
      return {
        ...next,
        phase: 'finished',
        yourTurn: false,
        end: msg,
        opponentAway: null,
        rematchAsked: false,
        rematchSent: false,
        announce: endText(v, msg),
      };
    case 'opponentDisconnected':
      return {
        ...next,
        opponentAway: msg.seconds,
        announce: t('opponent.disconnected', { name: name(v), seconds: msg.seconds }),
      };
    case 'opponentReconnected':
      return {
        ...next,
        opponentAway: null,
        announce: t('opponent.reconnected', { name: name(v) }),
      };
    case 'rematchRequested':
      return { ...next, rematchAsked: true, announce: t('result.rematchAsked', { name: name(v) }) };
    case 'state':
      return {
        ...next,
        code: msg.code,
        n: msg.n,
        phase: msg.phase,
        opponent: msg.opponent,
        yourTurn: msg.yourTurn,
        myWord: msg.yourWord,
        me: msg.you,
        them: msg.opponentBoard,
        nextSeq: msg.nextSeq,
        end: msg.phase === 'choosing' ? null : v.end,
        opponentReady: false,
        rematchAsked: false,
        rematchSent: false,
        wordError: null,
      };
    case 'error': {
      // Avant le début, le serveur ferme la partie quand l'autre joueur s'en va.
      const text =
        msg.code === 'gameNotFound' && v.opponent && v.phase !== 'finished'
          ? t('opponent.left', { name: name(v) })
          : errorText(msg.code, v.n);
      return { ...next, error: text, announce: text };
    }
    case 'pong':
      return v;
  }
}

export function endText(v: GameView, end: EndMsg): string {
  if (end.winner === 'you') {
    if (end.reason === 'forfeit') return t('result.forfeit', { name: name(v) });
    if (end.reason === 'left') return t('result.left', { name: name(v) });
    return t('result.win');
  }
  if (end.reason === 'left') return t('result.youLeft');
  return t('result.lose', { name: name(v) });
}

/** Durée lisible : « 1 min 05 s ». */
export function formatDuration(ms: number): string {
  const total = Math.round(ms / 1000);
  const min = Math.floor(total / 60);
  const sec = total % 60;
  return min > 0 ? `${min} min ${String(sec).padStart(2, '0')} s` : `${sec} s`;
}
