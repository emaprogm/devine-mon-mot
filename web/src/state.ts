/**
 * État de l'écran de partie, calculé uniquement à partir des messages de l'hôte.
 * Le même état sert au mode robot (hôte local) et au duel (serveur), ce qui garde
 * une seule interface pour les deux.
 */
import type { EndMsg, ErrorCode, HostMessage, WordRejectCode } from '@devine-mon-mot/shared';
import { normalize } from '@devine-mon-mot/dict';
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
  /** Cœurs de mensonge de chaque joueur au début (0 = variante désactivée). */
  coeurs: number;
  /** Mes mensonges déjà utilisés dans la manche. */
  myLies: number;
  /** Essais limités : mots entiers proposables par joueur (0 = illimité). */
  essais: number;
  /** Mes mots entiers ratés dans la manche. */
  myWrongWords: number;
  /** L'adversaire me demande cette lettre : à moi de répondre. */
  question: { letter: string; coeurs: number } | null;
  /** Ma lettre attend la réponse de l'adversaire. */
  waiting: string | null;
  /** Dernier mensonge démasqué : par moi (« theirs ») ou par l'adversaire (« mine »). */
  exposed: { letter: string; who: 'theirs' | 'mine' } | null;
  /** Mensonges révélés à la fin. */
  lies: { yours: string[]; theirs: string[] } | null;
  /** L'adversaire est tout près de trouver mon mot. */
  hot: boolean;
}

/** Cases encore cachées en dessous desquelles on prévient « ça devient chaud ». */
export const hotThreshold = (n: number): number => (n <= 5 ? 1 : 2);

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
    coeurs: 0,
    myLies: 0,
    essais: 0,
    myWrongWords: 0,
    question: null,
    waiting: null,
    exposed: null,
    lies: null,
    hot: false,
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
        coeurs: 0,
        myLies: 0,
        essais: 0,
        myWrongWords: 0,
        question: null,
        waiting: null,
        exposed: null,
        lies: null,
        hot: false,
        announce: msg.yourTurn ? t('play.yourTurn') : t('play.theirTurn', { name: name(v) }),
      };
    case 'letterResult': {
      const mine = msg.by === 'you';
      const board = mine ? v.me : v.them;
      const revealed = [...board.revealed];
      for (const p of msg.positions) revealed[p - 1] = msg.letter;
      const hit = msg.positions.length > 0;
      // Une lettre déjà ratée qui se révèle : c'était un mensonge.
      const exposedNow = hit && board.played.includes(msg.letter);
      const updated: Board = {
        revealed,
        played: board.played.includes(msg.letter) ? board.played : [...board.played, msg.letter],
        moves: board.moves + 1,
      };
      // Mon mensonge : l'adversaire a demandé une lettre de mon mot et a reçu « non ».
      const myLie = !mine && !hit && !!v.myWord && normalize(v.myWord).includes(msg.letter);
      const hidden = updated.revealed.filter((x) => x === null).length;
      let announce = mine
        ? t(hit ? 'play.youFound' : 'play.youMissed', { letter: msg.letter })
        : t(hit ? 'play.theyFound' : 'play.theyMissed', { name: name(v), letter: msg.letter });
      if (exposedNow) announce = mine ? `${name(v)} avait menti : il y a bien un ${msg.letter} !` : `${name(v)} a démasqué ton mensonge sur le ${msg.letter} !`;
      return {
        ...next,
        ...(mine ? { me: updated, nextSeq: msg.seq + 1, waiting: null } : { them: updated, question: null }),
        myLies: v.myLies + (myLie ? 1 : 0),
        exposed: exposedNow ? { letter: msg.letter, who: mine ? 'theirs' : 'mine' } : null,
        hot: v.hot || (!mine && hit && hidden > 0 && hidden <= hotThreshold(v.n)),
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
        myWrongWords: v.myWrongWords + (mine && !msg.correct ? 1 : 0),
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
        question: null,
        waiting: null,
        exposed: null,
        lies: msg.phase === 'choosing' ? null : v.lies,
        hot: false,
        myLies: msg.phase === 'choosing' ? 0 : v.myLies,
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
    case 'coeurs':
      return { ...next, coeurs: msg.each, myLies: 0 };
    case 'essais':
      return { ...next, essais: msg.each, myWrongWords: 0 };
    case 'letterAsked':
      return { ...next, question: { letter: msg.letter, coeurs: msg.coeurs }, announce: `${name(v)} demande s’il y a un ${msg.letter} dans ton mot.` };
    case 'waitingAnswer':
      return { ...next, waiting: msg.letter, sending: false, announce: `${name(v)} réfléchit à sa réponse…` };
    case 'mensonges':
      return { ...next, lies: { yours: msg.yours, theirs: msg.theirs } };
    case 'timeout':
      return msg.by === 'you'
        ? { ...next, nextSeq: msg.seq + 1, announce: 'Temps écoulé : tu passes ton tour.' }
        : { ...next, announce: `Temps écoulé : ${name(v)} passe son tour.` };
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
