/**
 * Devine mon mot, version PC et Android (0.1) : interface d'après la maquette Figma,
 * données sur l'appareil. Une seule page ; chaque écran est une fonction.
 * Le bouton retour d'Android et du navigateur revient à l'écran précédent (historique).
 */
import './styles/tokens.css';
import './styles/app.css';
import { Dictionary, normalize, type DictFile } from '@devine-mon-mot/dict';
import type { GameDoc, PartieOptions } from './duel/logic.js';
import { coeursPour, essaisPour, type HostMessage } from '@devine-mon-mot/shared';
import { h, mount } from './dom.js';
import { t } from './i18n.js';
import { LocalSession, workerBrain, type BotBrain } from './robot-session.js';
import { oublierSens, sensDe } from './definitions.js';
import { bruit, demande, musique, musiqueEnCours, parler, prechargerVoix, reveillerAudio, taire, voixDisponible, volume, type Bruit, type Phrase } from './ambiance.js';
import { formatDuration, initialView, letterStatus, reduce, type GameView } from './state.js';
import { STYLES, Store, stats, type Langue, type Level, type NiveauMots, type StyleName, type Theme } from './data/store.js';
import { avatarEl, ligneMenu, bandeau, btn, carteJoueur, carteStyle, cases, champ, chargement, entete, entetePc, logo, NOMS_STYLES, options, qr, reglage, touche, tuile } from './ui.js';
import { syncConfig, type SyncConfig } from './sync-config.js';
import type { Cloud, SyncState } from './sync/cloud.js';
import type { DuelSession } from './duel/session.js';
import type { AdminStats } from './sync/admin.js';

export const VERSION = '1.3.0';

type Route = 'E1' | 'E2' | 'R1' | 'D1' | 'D2' | 'D3' | 'J' | 'J4' | 'A1' | 'A2' | 'A3' | 'S1' | 'ADM' | 'C1' | 'A2S' | 'A2T' | 'A2O' | 'A2R' | 'A2B' | 'S2';

const app = document.getElementById('app')!;
const store = new Store();
const isAndroid = /Android/i.test(navigator.userAgent);
const isTauri = '__TAURI_INTERNALS__' in window;
const PLATFORM = isAndroid ? 'android' : isTauri ? 'windows' : 'navigateur';
if (isAndroid) document.documentElement.classList.add('android');
const canVibrate = isAndroid && typeof navigator.vibrate === 'function';

let route: Route = 'E1';
let dictionary: Dictionary | null = null;
let problem: { title: string; text: string } | null = null;
let brain: BotBrain | null = null;
let session: LocalSession | DuelSession | null = null;
let mode: 'robot' | 'duel' = 'robot';
let cloud: Cloud | null = null;
let cloudMod: typeof import('./sync/cloud.js') | null = null;
let duelMod: typeof import('./duel/session.js') | null = null;
let cheatBy: string | null = null;
let lastPartieId: string | null = null;
let busy = false;
let confirmLogout = false;
let account = { email: '', password: '', error: null as string | null, info: null as string | null };
let admin: { stats: AdminStats | null; error: string | null; loading: boolean } = { stats: null, error: null, loading: false };
let view: GameView | null = null;
let startedAt = 0;
let saved = false;
let draftWord = '';
let draftGuess = '';
let suggestions: string[] = [];
let joinCode = '';
/** Adresse de la version web : le QR du duel l'ouvre directement sur « Rejoindre », code rempli. */
const SITE_JEU = 'https://emaprogm.github.io/devine-mon-mot/jeu/';
let joinError: string | null = null;
let duelCode = '';
let nameError: string | null = null;
let notice: { type: 'succes' | 'erreur' | 'info'; text: string } | null = null;
let confirmQuit = false;
/** Fenêtre d'avertissement avant d'activer la voix des mensonges. */
let confirmVoixMensonges = false;
/** Mot dont on a demandé le sens avant de le choisir (écran J1). */
let sensDemande = '';
/** Petite annonce animée en haut de la partie (emoji + texte). */
let toast: { emoji: string; text: string; kind: 'bon' | 'mauvais' | 'chaud' } | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;
function annonce(emoji: string, text: string, kind: 'bon' | 'mauvais' | 'chaud', voix?: Phrase): void {
  toast = { emoji, text, kind };
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast = null; if (route === 'J') render(); }, 3200);
  if (voix) parler(voix, store.reglages().voix);
}
const playSound = (b: Bruit, on: boolean) => bruit(b, on);

// ---------- Dictionnaires (un par langue, chargé à la demande) ----------
const dicts = new Map<string, Dictionary>();
const fichierDe = (l: Langue) => (l === 'en' ? 'en' : l === 'es' ? 'es' : 'fr');
async function loadDict(l: Langue): Promise<Dictionary> {
  const f = fichierDe(l);
  const known = dicts.get(f);
  if (known) return known;
  const res = await fetch(`./dict.${f}.json`);
  if (!res.ok) throw new Error(`Dictionnaire ${f} introuvable (${res.status})`);
  const d = new Dictionary((await res.json()) as DictFile);
  dicts.set(f, d);
  return d;
}

// ---------- Options de la partie en cours ----------
interface Partie extends PartieOptions { coeurs: boolean }
let partie: Partie = { langue: 'fr', niveau: 'standards', delai: 0, coeurs: true, essais: true, voixMensonges: false };
/** Duel : avatars des deux joueurs, lus dans la partie en ligne. */
let duelAvatars: { me?: string; them?: string } = {};
/** Écran où revenir après la connexion. */
let apresConnexion: Route | null = null;
const LANGUES: { value: Langue; text: string; aide: string }[] = [
  { value: 'fr', text: 'Français', aide: 'Tous les mots français, même ceux venus de l’anglais (snack, parking…).' },
  { value: 'fr-pur', text: '100 % français', aide: 'Sans les mots venus de l’anglais : ils sont refusés et jamais proposés.' },
  { value: 'en', text: 'English', aide: 'Mots anglais : the whole game in English words.' },
  { value: 'es', text: 'Español', aide: 'Mots espagnols (le ñ se joue avec la touche N).' },
];
const NIVEAUX_MOTS: { value: NiveauMots; text: string; aide: string }[] = [
  { value: 'simples', text: 'Simples', aide: 'Des mots de tous les jours.' },
  { value: 'standards', text: 'Standards', aide: 'Des mots connus, un peu moins courants.' },
  { value: 'compliques', text: 'Compliqués', aide: 'Des mots rares : pour les champions.' },
];
const VOLUMES = [{ value: 'doux' as const, text: 'Doux' }, { value: 'normal' as const, text: 'Normal' }, { value: 'fort' as const, text: 'Fort' }];
const DELAIS = [{ value: 0, text: 'Sans limite' }, { value: 60, text: '1 minute' }, { value: 120, text: '2 minutes' }];
const texteDelai = (d: number) => (d ? `${d / 60} min par coup` : 'sans limite de temps');
function resumePartie(n: number): string {
  const l = LANGUES.find((x) => x.value === partie.langue)?.text ?? 'Français';
  const niv = NIVEAUX_MOTS.find((x) => x.value === partie.niveau)?.text.toLowerCase() ?? '';
  return [`${n} lettres`, l, `mots ${niv}`, texteDelai(partie.delai), partie.coeurs ? 'cœurs de mensonge' : 'sans mensonge',
    partie.essais ? `${essaisPour(n)} essais pour le mot` : 'essais illimités', partie.coeurs && partie.voixMensonges ? 'voix des mensonges' : null].filter(Boolean).join(' · ');
}

// ---------- Temps de réflexion ----------
let tourDepuis = 0;
let questionDepuis = 0;
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;
function resteTour(): number { if (!tourDepuis) tourDepuis = Date.now(); return Math.max(0, Math.ceil(partie.delai - (Date.now() - tourDepuis) / 1000)); }
function resteQuestion(): number { if (!questionDepuis) questionDepuis = Date.now(); return Math.max(0, Math.ceil(partie.delai - (Date.now() - questionDepuis) / 1000)); }
function minuteur(id: string, reste: number): HTMLElement {
  return h('span', { class: `minuteur${reste <= 10 ? ' urgent' : ''}`, id, role: 'timer', 'aria-label': `Temps restant : ${reste} secondes` }, `⏱ ${mmss(reste)}`);
}
setInterval(() => {
  if (route !== 'J' || !view || view.phase !== 'playing' || !partie.delai || !session) return;
  const r = store.reglages();
  if (view.question) {
    const left = resteQuestion();
    const el = document.getElementById('minuteur-q');
    if (el) { el.textContent = `⏱ ${mmss(left)}`; el.classList.toggle('urgent', left <= 10); }
    if (left <= 5 && left > 0) playSound('tic', r.sounds);
    // Temps écoulé : la réponse vraie part toute seule.
    if (left <= 0) answerLetter(false);
  } else if (view.yourTurn && !view.waiting && !view.sending && !confirmQuit) {
    const left = resteTour();
    const el = document.getElementById('minuteur');
    if (el) { el.textContent = `⏱ ${mmss(left)}`; el.classList.toggle('urgent', left <= 10); }
    if (left <= 5 && left > 0) playSound('tic', r.sounds);
    if (left <= 0) passTurn();
  }
}, 1000);
function passTurn(): void {
  if (!session || !view || !view.yourTurn || view.sending || view.waiting) return;
  view = { ...view, sending: true };
  session.send({ v: 1, t: 'pass', seq: view.nextSeq });
}

// ---------- Sons des boutons, et audio débloqué au premier toucher ----------
document.addEventListener('pointerdown', () => {
  volume(store.reglages().volume ?? 'fort');
  reveillerAudio();
  prechargerVoix();
  const r = store.reglages();
  if (route === 'J' && view?.phase === 'playing' && r.musique && !musiqueEnCours()) musique(true, view.hot);
}, true);
document.addEventListener('click', (e) => {
  const b = (e.target as Element | null)?.closest?.('button');
  const r = store.reglages();
  if (!b || b.disabled || !r.clics) return;
  playSound(b.classList.contains('touche') ? 'touche' : 'clic', true);
}, true);

// ---------- Thème et style ----------
const media = window.matchMedia('(prefers-color-scheme: dark)');
function effectiveTheme(): 'light' | 'dark' {
  const th = store.reglages().theme;
  return th === 'auto' ? (media.matches ? 'dark' : 'light') : th;
}
function applyLook(): void {
  const r = store.reglages();
  document.documentElement.dataset.style = r.style;
  document.documentElement.dataset.theme = effectiveTheme();
}
media.addEventListener('change', () => { applyLook(); render(); });

// ---------- Navigation ----------
function go(next: Route, replace = false): void {
  notice = null;
  if (replace) history.replaceState({ r: next }, ''); else history.pushState({ r: next }, '');
  route = next;
  if (next !== 'J') musique(false);
  if (next === 'ADM' && !admin.stats) void loadAdmin();
  account.error = null;
  render();
  window.scrollTo(0, 0);
}
window.addEventListener('popstate', (e) => {
  const r = (e.state as { r?: Route } | null)?.r ?? 'E2';
  if (route === 'J' && view && view.phase !== 'finished' && r !== 'J') {
    // Pendant une partie, le retour demande confirmation au lieu de quitter.
    history.pushState({ r: 'J' }, '');
    confirmQuit = true;
    render();
    return;
  }
  if (r === 'J' && !session) { go('E2', true); return; }
  route = r === 'E1' ? 'E2' : r;
  render();
});
const back = () => history.back();
const home = () => { leaveGame(); go('E2'); };

// ---------- Partie contre le robot ----------
async function startRobot(): Promise<void> {
  const p = store.profil();
  const name = p.name.trim();
  if (!name || name.length > 20) { nameError = t('setup.nameRequired'); render(); return; }
  nameError = null;
  const r = store.reglages();
  try { dictionary = await loadDict(r.langue); } catch { notice = { type: 'erreur', text: 'Le dictionnaire de cette langue n’a pas pu être chargé.' }; render(); return; }
  partie = { langue: r.langue, niveau: r.niveauMots, delai: r.delai, coeurs: r.coeurs, essais: r.essais, voixMensonges: r.voixMensonges };
  leaveGame();
  brain ??= workerBrain();
  view = initialView('robot', r.n);
  saved = false; draftWord = ''; draftGuess = ''; cheatBy = null; mode = 'robot'; sensDemande = '';
  suggestions = pickSuggestions(r.n);
  toast = null;
  session = new LocalSession({ n: r.n, level: r.level, dictionary, brain, listener: onMessage, robotName: t('robot.name'), coeurs: r.coeurs, essais: r.essais,
    pur: r.langue === 'fr-pur', niveau: r.niveauMots });
  go('J');
}

function pickSuggestions(n: number): string[] {
  return dictionary ? dictionary.pick(n, 6, { niveau: partie.niveau, pur: partie.langue === 'fr-pur' }).map(([accented]) => accented.toUpperCase()) : [];
}

function leaveGame(): void {
  if (session && view && view.phase !== 'finished') session.send({ v: 1, t: 'leave' });
  session?.close();
  session = null;
  confirmQuit = false;
  if (mode === 'duel') localStorage.removeItem('dmm.duel.encours');
}

function onMessage(msg: HostMessage): void {
  if (!view) return;
  const before = view;
  view = reduce(view, msg);
  const r = store.reglages();
  const opp = view.opponent ?? t('robot.name');
  // Temps de réflexion : le compte à rebours repart à chaque tour et à chaque question.
  if (view.phase === 'playing' && view.yourTurn && !view.waiting && (!before.yourTurn || before.phase !== 'playing' || before.waiting || msg.t === 'timeout')) tourDepuis = Date.now();
  if (view.question && !before.question) questionDepuis = Date.now();
  if (msg.t === 'start') { startedAt = Date.now(); toast = null; reveillerAudio(); musique(r.musique); }
  if (msg.t === 'timeout') {
    playSound('temps', r.sounds);
    if (msg.by === 'you') annonce('⏰', 'Temps écoulé : tu passes ton tour.', 'mauvais', 'temps-moi');
    else annonce('⏰', `Temps écoulé : ${opp} passe son tour.`, 'bon', 'temps-lui');
  }
  if (msg.t === 'letterAsked') {
    playSound('ask', r.sounds);
    parler(demande(msg.letter), r.voix);
    if (r.vibrations && canVibrate) navigator.vibrate([20, 40, 20]);
  }
  if (msg.t === 'letterResult') {
    const hit = msg.positions.length > 0;
    if (msg.by === 'you' && hit && r.vibrations && canVibrate) navigator.vibrate(30);
    if (view.exposed?.who === 'theirs') {
      playSound('exposed', r.sounds);
      annonce('🤥', `Démasqué ! ${opp} avait menti sur le ${msg.letter}.`, 'bon', 'demasque-lui');
    } else if (view.exposed?.who === 'mine') {
      playSound('exposed', r.sounds);
      annonce('😬', `${opp} a démasqué ton mensonge sur le ${msg.letter}.`, 'mauvais', 'demasque-moi');
    } else if (msg.by === 'you') {
      playSound(hit ? 'found' : 'missed', r.sounds);
      if (hit && view.phase === 'playing') annonce('🎉', `Bien joué ! Le ${msg.letter} est dans le mot de ${opp}.`, 'bon', 'oui');
      else if (!hit) parler('non', r.voix);
    } else if (!view.coeurs && msg.by === 'opponent') {
      playSound(hit ? 'missed' : 'found', r.sounds);
      parler('joue', r.voix);
    } else if (view.myLies > before.myLies) {
      playSound('lie', r.sounds);
      const left = view.coeurs - view.myLies;
      const fois = view.myLies > 1 ? `${view.myLies} fois` : 'une fois';
      annonce('🤫', `Mensonge réussi sur le ${msg.letter} ! Tu as menti ${fois}. ${left ? `Il te reste ${left} ${left > 1 ? 'cœurs' : 'cœur'}.` : 'Plus de cœur : tu devras dire la vérité.'}`, 'chaud', partie.voixMensonges ? `mensonge-${Math.min(Math.max(left, 0), 2)}` as Phrase : undefined);
    } else {
      playSound(hit ? 'missed' : 'found', r.sounds);
    }
    if (view.hot && !before.hot && view.phase === 'playing') {
      playSound('hot', r.sounds);
      annonce('🔥', `Ça devient chaud ! ${opp} est tout près de découvrir ton mot.`, 'chaud', 'chaud');
      musique(r.musique, true);
    }
  }
  // Changement de tour annoncé à voix haute (après la phrase précédente, sans la couper).
  if (view.phase === 'playing' && view.yourTurn && (!before.yourTurn || before.phase !== 'playing')) parler('tour', r.voix);
  if (msg.t === 'wordResult' && msg.by === 'you' && !msg.correct) playSound('missed', r.sounds);
  if (msg.t === 'wordResult' && msg.by === 'opponent' && !msg.correct) parler('joue', r.voix);
  if (msg.t === 'wordResult' && msg.by === 'you') draftGuess = '';
  if (msg.t === 'end') {
    playSound(msg.winner === 'you' ? 'win' : 'lose', r.sounds);
    musique(false);
    toast = null;
    taire();
    parler(msg.winner === 'you' ? (msg.reason === 'found' ? 'gagne' : 'quitte') : 'perdu', r.voix);
    if (!saved) {
      saved = true;
      lastPartieId = store.addPartie({
        mode, opponent: before.opponent ?? t('robot.name'), level: mode === 'robot' ? r.level : null, n: before.n, won: msg.winner === 'you', reason: msg.reason,
        myMoves: msg.yourMoves, theirMoves: msg.opponentMoves, durationMs: msg.durationMs, myWord: msg.yourWord, theirWord: msg.opponentWord, endedAt: Date.now(),
      });
    }
  }
  if (msg.t === 'state') { rematchSent = false; saved = false; cheatBy = null; draftWord = ''; suggestions = pickSuggestions(view.n); }
  if (mode === 'duel' && route === 'D2' && view.phase === 'choosing') { go('J', true); return; }
  if (route === 'J' || route === 'D2') render();
}

function sendWord(word: string): void {
  if (!session || !view) return;
  session.send({ v: 1, t: 'setWord', word });
}
function guessLetter(letter: string): void {
  if (!session || !view || !view.yourTurn || view.sending || view.waiting || view.phase !== 'playing') return;
  // Avec les cœurs, une lettre ratée peut être redemandée (pas une lettre trouvée).
  if (view.me.played.includes(letter) && (!view.coeurs || view.me.revealed.includes(letter))) return;
  view = { ...view, sending: true };
  session.send({ v: 1, t: 'guessLetter', letter, seq: view.nextSeq });
}
function answerLetter(lie: boolean): void {
  if (!session || !view?.question) return;
  view = { ...view, question: null };
  session.send({ v: 1, t: 'answerLetter', lie });
  render();
}
function guessWord(): void {
  if (!session || !view || !view.yourTurn || view.sending || view.waiting) return;
  const w = draftGuess.trim();
  if (!w) return;
  view = { ...view, sending: true };
  session.send({ v: 1, t: 'guessWord', word: w, seq: view.nextSeq });
}
let rematchSent = false;
function rematch(): void {
  if (!session || !view) return;
  if (mode === 'duel') rematchSent = true;
  saved = false; draftWord = ''; draftGuess = '';
  suggestions = pickSuggestions(view.n);
  session.send({ v: 1, t: 'rematch' });
  render();
}

// Clavier physique (PC) : une lettre la joue, sauf quand on écrit dans un champ.
document.addEventListener('keydown', (e) => {
  if (route !== 'J' || !view || view.phase !== 'playing' || confirmQuit || view.question) return;
  const target = e.target as HTMLElement;
  if (target.tagName === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toUpperCase();
  if (/^[A-Z]$/.test(k)) { e.preventDefault(); guessLetter(k); }
});

// ---------- Gabarit commun ----------
type Head = { title: string; back?: { text: string; onClick: () => void } | null; pc: 'nav' | { text: string; onClick: () => void }; active?: string };
function screen(head: Head, ...body: (Node | null | false)[]): HTMLElement {
  const nav = [
    { text: 'Accueil', r: 'E2' as Route }, { text: 'Règles', r: 'A1' as Route }, { text: 'Réglages', r: 'A2' as Route }, { text: 'Profil', r: 'S1' as Route },
  ].map((x) => ({ text: x.text, active: x.text === head.active, onClick: () => (route === x.r ? undefined : go(x.r)) }));
  const tel = head.title ? entete(head.title, head.back === undefined ? { text: 'Retour', onClick: back } : head.back) : null;
  const pc = head.pc === 'nav' ? entetePc(nav) : entetePc(null, head.pc);
  // Sans compte configuré (appli locale), rien n'est ajouté : l'écran reste celui de Figma.
  const flottant = cloud && !tel ? h('div', { class: 'sync-flottant tel-seul' }, syncPoint()) : null;
  if (cloud) { tel?.children[0]?.after(syncPoint()); pc.children[1]?.after(syncPoint()); }
  return h('div', { class: 'ecran' }, flottant, tel, pc, ...body);
}

/** État de la synchronisation, toujours visible en haut (point seul sur téléphone). */
function syncPoint(): HTMLElement {
  const st: SyncState = cloud?.state ?? 'local';
  const text = cloud ? (cloudMod?.SYNC_TEXT[st] ?? '') : 'Sur cet appareil seulement';
  return h('span', { class: `sync ${st}`, role: 'status', title: text, 'aria-label': `Synchronisation : ${text}` },
    h('i', { 'aria-hidden': 'true' }), h('span', { class: 'texte' }, text));
}

function render(): void {
  applyLook();
  const el = (() => {
    switch (route) {
      case 'E1': return E1();
      case 'E2': return E2();
      case 'R1': return R1();
      case 'D1': return D1();
      case 'D2': return D2();
      case 'D3': return D3();
      case 'J': return view ? (view.phase === 'finished' && view.end ? J3() : view.phase === 'playing' ? J2() : J1()) : E2();
      case 'J4': return J4();
      case 'A1': return A1();
      case 'A2': return A2();
      case 'A3': return A3();
      case 'S1': return S1();
      case 'ADM': return ADM();
      case 'C1': return C1();
      case 'A2S': return A2S();
      case 'A2T': return A2T();
      case 'A2O': return A2O();
      case 'A2R': return A2R();
      case 'A2B': return A2B();
      case 'S2': return S2();
    }
  })();
  const focused = document.activeElement?.id;
  mount(app, el, confirmQuit ? quitDialog() : null, confirmVoixMensonges ? voixMensongesDialog() : null, confirmLogout ? logoutDialog() : null,
    route === 'J' && view?.question && view.phase === 'playing' && !confirmQuit ? questionDialog() : null,
    route === 'J' && toast && view?.phase === 'playing' ? toastEl() : null);
  if (focused) (document.getElementById(focused) as HTMLInputElement | null)?.focus();
}

// ---------- Écrans ----------
function E1(): HTMLElement {
  return h('div', { class: 'ecran' }, h('main', { class: 'contenu centre', style: 'gap:18px' },
    logo(true), h('h1', { class: 't-titre', style: 'font-size:30px' }, 'Devine mon mot'), chargement(), h('p', { class: 't-aide', style: 'font-size:15px' }, t('choose.loading'))));
}

function resumable(): boolean {
  return !!cloud?.user && !session && !!duelMod && /^[A-Z]{4}$/.test(localStorage.getItem('dmm.duel.encours') ?? '');
}

function E2(): HTMLElement {
  return screen({ title: '', pc: 'nav', active: 'Accueil' },
    h('main', { class: 'contenu e2' },
      h('div', { class: 'hero' }, logo(true), h('h1', { class: 't-titre' }, t('app.title')), h('p', { class: 'accroche' }, t('app.tagline')), cases(['M', 'O', 'T', null], 'L')),
      h('div', { class: 'pousse tel-seul' }),
      h('div', { class: 'panneau actions' },
        resumable() ? h('div', { class: 'col', style: 'gap:8px' }, bandeau('info', 'Une partie en ligne est en cours.'), btn('secondaire', 'Reprendre la partie', () => void startDuel(localStorage.getItem('dmm.duel.encours')!).then((ok) => { if (ok) go('J'); else { localStorage.removeItem('dmm.duel.encours'); render(); } }), { plein: true })) : null,
        bienvenue(),
        h('h2', { class: 't-titre pc-seul', style: 'font-size:22px' }, 'Une partie ?'),
        btn('principal', t('home.robot'), () => go('R1'), { plein: true }),
        btn('secondaire', t('home.create'), () => versDuel('D1'), { plein: true }),
        btn('secondaire', t('home.join'), () => versDuel('D3'), { plein: true }),
        h('p', { class: 't-aide pc-seul' }, 'Le duel se joue en ligne : chacun sur son appareil, avec un compte.')),
      h('nav', { class: 'liens tel-seul', 'aria-label': 'Menu' },
        btn('discret', t('home.rules'), () => go('A1')), btn('discret', t('home.settings'), () => go('A2')), btn('discret', t('home.about'), () => go('A3')), btn('discret', 'Profil', () => go('S1')))));
}

/** Accueil : connecté (avatar et prénom) ou invitation à se connecter, sur un écran à part. */
function bienvenue(): HTMLElement | null {
  if (!cloud) return null;
  const p = store.profil();
  if (cloud.user) {
    return h('button', { class: 'bienvenue', type: 'button', onclick: () => go('S1') }, avatarEl(p.avatar, p.name || 'Joueur', 'moyen'),
      h('span', { class: 'textes' }, h('span', { class: 'titre' }, `Bonjour ${p.name.trim() || 'à toi'} !`), h('span', { class: 'detail' }, 'Connecté : tes parties sont sauvegardées.')));
  }
  return h('div', { class: 'panneau plat invitation', style: 'gap:8px' },
    h('p', { style: 'margin:0;font-weight:600' }, 'Pas encore connecté'),
    h('p', { class: 't-aide', style: 'margin:0' }, 'Connecte-toi pour jouer en duel avec un ami et retrouver tes parties sur tous tes appareils.'),
    btn('secondaire', 'Se connecter', () => { apresConnexion = 'E2'; go('C1'); }, { plein: true }));
}
/** Le duel demande un compte : sans compte, on passe d'abord par l'écran de connexion. */
function versDuel(r: Route): void {
  if (cloud && !cloud.user) { apresConnexion = r; go('C1'); notice = { type: 'info', text: 'Le duel se joue en ligne : connecte-toi d’abord (un compte gratuit avec ton e-mail).' }; render(); return; }
  go(r);
}

/** Options communes à toutes les parties : langue et niveau des mots, temps de réflexion. */
function optionsPartie(r: ReturnType<typeof store.reglages>): HTMLElement[] {
  const aide = (x: string) => h('p', { class: 't-aide', style: 'font-size:12px;margin-top:-6px' }, x);
  return [
    options('Langue des mots', LANGUES, r.langue, (langue) => { store.setReglages({ langue }); render(); }),
    aide(LANGUES.find((x) => x.value === r.langue)?.aide ?? ''),
    options('Niveau des mots', NIVEAUX_MOTS, r.niveauMots, (niveauMots) => { store.setReglages({ niveauMots }); render(); }),
    aide(`${NIVEAUX_MOTS.find((x) => x.value === r.niveauMots)?.aide ?? ''} Ce sont les mots proposés${''} et ceux du robot.`),
    options('Temps de réflexion', DELAIS, r.delai, (delai) => { store.setReglages({ delai }); render(); }),
    aide(r.delai ? `À chaque coup, ${r.delai / 60} min pour jouer (sinon tu passes ton tour) et pour répondre (sinon la vérité part toute seule).` : 'Chacun prend le temps qu’il veut.'),
  ];
}

const LENGTHS = [4, 5, 6, 7, 8, 9, 10].map((n) => ({ value: n, text: String(n) }));
const LEVELS: { value: Level; text: string }[] = [{ value: 'easy', text: t('level.easy') }, { value: 'medium', text: t('level.medium') }, { value: 'hard', text: t('level.hard') }];

function nameField(help?: string) {
  return champ({ id: 'prenom', label: t('setup.name'), value: store.profil().name, placeholder: t('setup.namePlaceholder'), max: 20, help: help ?? null, error: nameError,
    onInput: (v) => { store.setProfil({ name: v.slice(0, 20) }); if (nameError) { nameError = null; } } }).el;
}

function form(title: string, items: (Node | null)[], cta: { text: string; onClick: () => void; disabled?: boolean }, backText = 'Retour') {
  return h('main', { class: 'contenu' }, h('div', { class: 'carte-form' },
    h('h2', { class: 't-titre t-ecran' }, title), ...items, h('div', { class: 'pousse' }),
    h('div', { class: 'boutons' }, btn('secondaire', backText, back, { extra: 'pc-seul' }), btn('principal', cta.text, cta.onClick, { plein: true, disabled: cta.disabled }))));
}

function coeursOption(on: boolean, n: number): HTMLElement {
  const k = coeursPour(n);
  return h('div', { class: 'panneau plat', style: 'gap:6px;padding:12px 16px' },
    reglage('Cœurs de mensonge', on, (coeurs) => { store.setReglages({ coeurs }); render(); }, ['Activés', 'Désactivés']),
    h('p', { class: 't-aide', style: 'font-size:12px' }, on ? `${k} ${k > 1 ? 'cœurs' : 'cœur'} chacun avec ${n} lettres : tu peux mentir ${k > 1 ? `${k} fois` : 'une fois'} en disant « non ».` : 'Partie classique : toutes les réponses sont vraies.'));
}

function essaisOption(on: boolean, n: number): HTMLElement {
  const k = essaisPour(n);
  return h('div', { class: 'panneau plat', style: 'gap:6px;padding:12px 16px' },
    reglage('Essais limités', on, (essais) => { store.setReglages({ essais }); render(); }, ['Activés', 'Désactivés']),
    h('p', { class: 't-aide', style: 'font-size:12px' }, on ? `${k} essais chacun avec ${n} lettres pour proposer le mot entier. Ensuite, on continue avec des lettres.` : 'On peut proposer le mot entier autant de fois qu’on veut.'));
}

function voixMensongesOption(r: ReturnType<typeof store.reglages>): HTMLElement | null {
  if (!r.coeurs) return null;
  return h('div', { class: 'panneau plat', style: 'gap:6px;padding:12px 16px' },
    reglage('Voix des mensonges', r.voixMensonges, (on) => { if (on) confirmVoixMensonges = true; else store.setReglages({ voixMensonges: false }); render(); }, ['Activée', 'Désactivée']),
    h('p', { class: 't-aide', style: 'font-size:12px' }, r.voixMensonges ? 'La voix dit aussi quand tu mens et combien de cœurs il te reste.' : 'La voix annonce les tours et les réponses, mais jamais tes mensonges.'));
}

function voixMensongesDialog(): HTMLElement {
  return h('div', { class: 'voile', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'vm-titre' },
    h('div', { class: 'panneau' }, h('h2', { class: 't-titre', id: 'vm-titre', style: 'font-size:20px' }, '⚠️ Voix des mensonges'),
      h('p', { style: 'margin:0' }, 'Attention, tu es en train d’activer la voix pour les mensonges : elle dira à voix haute quand tu mens et combien de cœurs il te reste.'),
      h('p', { style: 'margin:0;font-weight:600' }, 'Assure-toi que ton adversaire est loin de toi, ou qu’il n’est pas dans la même pièce que toi.'),
      h('div', { class: 'ligne', style: 'justify-content:flex-end;flex-wrap:wrap' },
        btn('secondaire', 'Annuler', () => { confirmVoixMensonges = false; render(); }),
        btn('principal', 'Activer', () => { confirmVoixMensonges = false; store.setReglages({ voixMensonges: true }); render(); }))));
}

/** Sens d'un mot (Wiktionnaire), mis à jour sur place quand la réponse arrive. */
function panneauSens(mot: string, titre: string): HTMLElement {
  const id = `sens-${mot.toLowerCase().replace(/[^a-zà-ÿñ]/g, '')}`;
  const langue = partie.langue;
  const remplacer = () => document.getElementById(id)?.replaceWith(construire());
  function construire(): HTMLElement {
    const e = sensDe(mot, langue, remplacer);
    const corps: (HTMLElement | null)[] = e.etat === 'attente' ? [h('p', { class: 't-aide' }, 'Je cherche le sens du mot…')]
      : e.etat === 'ok' ? e.fiche.sens.flatMap((s) => [h('p', { class: 'sens-nature' }, s.nature), h('ol', { class: 'sens-liste' }, ...s.definitions.map((d) => h('li', {}, d))),
        s.exemple ? h('p', { class: 't-aide sens-exemple' }, `Exemple : « ${s.exemple} »`) : null])
      : e.etat === 'absent' ? [h('p', { class: 't-aide' }, 'Pas de définition trouvée pour ce mot dans le Wiktionnaire.')]
      : [h('p', { class: 't-aide' }, 'Le sens n’a pas pu être chargé : il faut Internet.'), btn('discret', 'Réessayer', () => { oublierSens(mot, langue); remplacer(); })];
    return h('section', { class: 'panneau plat sens', id, style: 'gap:6px;width:100%' }, h('p', { class: 't-libelle' }, `📖 ${titre}`), ...corps,
      e.etat === 'ok' ? h('p', { class: 't-aide', style: 'font-size:11px;margin:0' }, 'Source : Wiktionnaire (licence CC BY-SA).') : null);
  }
  return construire();
}

function R1(): HTMLElement {
  const r = store.reglages();
  return screen({ title: t('setup.robotTitle'), pc: 'nav' }, form('Choisis ta partie', [
    options(t('setup.length'), LENGTHS, r.n, (n) => { store.setReglages({ n }); render(); }),
    options(t('setup.level'), LEVELS, r.level, (level) => { store.setReglages({ level }); render(); }),
    ...optionsPartie(r),
    coeursOption(r.coeurs, r.n),
    voixMensongesOption(r),
    essaisOption(r.essais, r.n),
    nameField('Retenu pour la prochaine partie.'),
    notice && route === 'R1' ? bandeau(notice.type, notice.text) : null,
  ], { text: t('setup.start'), onClick: () => void startRobot() }));
}

const PAS_DE_COMPTE = 'Le duel se joue en ligne : connecte-toi d’abord dans Réglages (un compte gratuit avec ton e-mail).';
const PAS_DE_FIREBASE = 'Le duel en ligne n’est pas encore branché sur cette version (configuration Firebase vide).';
function duelReady(): string | null {
  if (!cloud) return PAS_DE_FIREBASE;
  if (!cloud.user) return PAS_DE_COMPTE;
  if (navigator.onLine === false) return 'Pas de connexion Internet : le duel en ligne en a besoin.';
  return null;
}
function needAccount(): HTMLElement | null {
  const why = duelReady();
  if (!why) return null;
  return h('div', { class: 'col', style: 'gap:8px' }, bandeau('info', why), cloud && !cloud.user ? btn('secondaire', 'Me connecter', () => { apresConnexion = route; go('C1'); }) : null);
}

function D1(): HTMLElement {
  const r = store.reglages();
  return screen({ title: t('setup.createTitle'), pc: 'nav' }, form('Un duel à distance', [
    options(t('setup.length'), LENGTHS, r.n, (n) => { store.setReglages({ n }); render(); }),
    ...optionsPartie(r),
    coeursOption(r.coeurs, r.n),
    voixMensongesOption(r),
    essaisOption(r.essais, r.n),
    nameField(),
    h('div', { class: 'panneau discret plat' }, h('p', { style: 'margin:0;font-size:14px' }, 'Tu recevras un code de 4 lettres à donner à ton ami. Il verra ces options en arrivant. Chacun joue sur son appareil, avec un compte et Internet.')),
    needAccount(),
    notice && route === 'D1' ? bandeau(notice.type, notice.text) : null,
  ], { text: busy ? 'Création…' : t('setup.createButton'), onClick: () => void createGame(), disabled: busy || !!duelReady() }));
}

function checkName(): string | null {
  const name = store.profil().name.trim();
  if (!name || name.length > 20) { nameError = t('setup.nameRequired'); render(); return null; }
  nameError = null;
  return name;
}

async function loadDuel() { duelMod ??= await import('./duel/session.js'); return duelMod; }

async function startDuel(code: string, known?: GameDoc | null): Promise<boolean> {
  if (!cloud?.user || !duelMod) return false;
  const g = known ?? (await duelMod.readDuel(cloud.db, code));
  if (!g) return false;
  partie = { ...duelMod.OPTIONS_PAR_DEFAUT, ...g.options, coeurs: !!g.coeurs };
  try { dictionary = await loadDict(partie.langue); } catch { return false; }
  leaveGame();
  duelAvatars = {};
  mode = 'duel'; saved = false; draftWord = ''; draftGuess = ''; cheatBy = null; sensDemande = '';
  view = initialView('duel', g.n);
  suggestions = [];
  duelCode = code;
  localStorage.setItem('dmm.duel.encours', code);
  const keeper = { get: (k: string) => localStorage.getItem(`dmm.${k}`), set: (k: string, v: string) => localStorage.setItem(`dmm.${k}`, v) };
  session = new duelMod.DuelSession(cloud.db, code, cloud.user.uid, dictionary, (m) => { if (!suggestions.length && view) suggestions = pickSuggestions(view.n); onMessage(m); }, keeper, {
    onCheat: (name) => {
      cheatBy = name;
      if (lastPartieId) store.remove(lastPartieId);
      render();
    },
    onProblem: (text) => { notice = { type: 'erreur', text }; render(); },
    onGame: (doc) => {
      const mine = doc.host.uid === cloud?.user?.uid ? doc.host : doc.guest;
      const theirs = doc.host.uid === cloud?.user?.uid ? doc.guest : doc.host;
      duelAvatars = { me: mine?.avatar, them: theirs?.avatar };
    },
  });
  return true;
}

async function createGame(): Promise<void> {
  const name = checkName();
  if (!name || duelReady() || !cloud?.user) return;
  busy = true; notice = null; render();
  try {
    const m = await loadDuel();
    const r = store.reglages();
    const code = await m.createDuel(cloud.db, cloud.user.uid, name, r.n, r.coeurs, { langue: r.langue, niveau: r.niveauMots, delai: r.delai, essais: r.essais, voixMensonges: r.coeurs && r.voixMensonges }, store.profil().avatar);
    await startDuel(code);
    busy = false;
    go('D2');
  } catch (e) {
    busy = false;
    notice = { type: 'erreur', text: e instanceof Error ? e.message : 'La partie n’a pas pu être créée.' };
    render();
  }
}

function D2(): HTMLElement {
  const attente = (extra: string) => h('div', { class: `attente ${extra}` }, chargement(true), h('span', {}, t('waiting.wait')));
  const scan = "Ou fais scanner ce QR code par l'autre joueur";
  const cancel = () => { leaveGame(); view = null; back(); };
  return screen({ title: t('waiting.title'), back: { text: 'Annuler', onClick: cancel }, pc: { text: 'Annuler', onClick: cancel } },
    h('main', { class: 'contenu d2', style: 'gap:14px' },
      h('div', { class: 'col gauche', style: 'gap:14px;--fb:288px' },
        h('h2', { class: 't-titre t-ecran pc-seul' }, t('waiting.title')),
        h('p', { class: 't-aide', style: 'font-size:14px' }, t('waiting.code')), cases([...duelCode], 'L', 'g8', `Code ${duelCode}`),
        h('div', { class: 'pc-seul' }, bandeau('info', 'Ton ami ouvre « Rejoindre une partie » et tape ce code.')),
        notice ? bandeau(notice.type, notice.text) : null,
        attente('pc-seul')),
      h('div', { class: 'col', style: 'align-items:center;gap:12px;text-align:center' },
        h('p', { class: 't-aide tel-seul', style: 'font-size:14px' }, scan + ' :'),
        h('div', { class: 'panneau centre', style: 'padding:12px' }, qr(`${SITE_JEU}?code=${duelCode}`), h('p', { class: 't-aide pc-seul', style: 'font-size:12px' }, scan)),
        h('div', { class: 'tel-seul' }, bandeau('info', 'Ton ami ouvre « Rejoindre une partie » et tape ce code.'))),
      h('div', { class: 'pousse tel-seul' }),
      attente('tel-seul')));
}

const JOIN_TEXT: Record<string, string> = {
  introuvable: 'Aucune partie avec ce code. Vérifie les 4 lettres.',
  complete: 'Cette partie a déjà deux joueurs.',
  toi: 'C’est ta propre partie : donne ce code à ton ami.',
  reseau: 'Impossible de joindre la partie. Vérifie ta connexion Internet.',
};
async function joinGame(): Promise<void> {
  if (joinCode.length !== 4) { joinError = t('join.codeInvalid'); render(); return; }
  const name = checkName();
  if (!name || duelReady() || !cloud?.user) return;
  busy = true; joinError = null; render();
  const m = await loadDuel();
  const res = await m.joinDuel(cloud.db, joinCode, cloud.user.uid, name, store.profil().avatar);
  if (res !== true) { busy = false; joinError = JOIN_TEXT[res]; render(); return; }
  const ok = await startDuel(joinCode);
  busy = false;
  if (!ok) { joinError = JOIN_TEXT.reseau; render(); return; }
  go('J');
}

function D3(): HTMLElement {
  return screen({ title: t('join.title'), pc: 'nav' }, form('Rejoins ton ami', [
    joinError ? bandeau('erreur', joinError) : null,
    needAccount(),
    champ({ id: 'code', label: t('join.code'), value: joinCode, max: 4, upper: true, help: t('join.codeHelp'), error: null,
      onInput: (v) => { joinCode = v.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); }, onEnter: () => void joinGame() }).el,
    nameField(),
  ], { text: busy ? 'Connexion…' : t('join.button'), onClick: () => void joinGame(), disabled: busy || !!duelReady() }));
}

function J1(): HTMLElement {
  const v = view!;
  const opp = v.opponent ?? t('robot.name');
  const accepted = v.myWord;
  const left = h('div', { class: 'col', style: 'gap:12px;--fb:520px' },
    h('h2', { class: 't-titre t-ecran grand' }, t('choose.title', { n: v.n })),
    h('p', { class: 't-aide', style: 'font-size:14px' }, t('choose.against', { name: opp })),
    h('p', { class: 'resume-partie', 'aria-label': 'Options de la partie' }, resumePartie(v.n)));
  if (accepted) {
    left.append(
      h('div', { class: 'panneau centre' }, h('p', { class: 't-libelle' }, 'Ton mot'), cases([...accepted.toUpperCase()], 'L')),
      bandeau('succes', `Mot accepté. ${opp} ne le verra pas avant la fin.`),
      panneauSens(accepted, `Le sens de ton mot, ${accepted.toUpperCase()}`),
      h('div', { class: 'attente', style: 'margin-top:auto' }, chargement(true), h('span', {}, t('choose.waitOpponent', { name: opp }))));
    return screen({ title: 'Ton mot secret', back: { text: 'Quitter', onClick: () => { confirmQuit = true; render(); } }, pc: { text: 'Quitter', onClick: () => { confirmQuit = true; render(); } } },
      h('main', { class: 'contenu haut' }, left));
  }
  const grid = h('div', { class: 'propositions' });
  suggestions.forEach((w, i) => grid.append(btn('secondaire', w, () => sendWord(w), { plein: true, extra: i === 5 ? 'pc-seul' : '' })));
  left.append(h('p', { class: 't-libelle' }, t('choose.suggestions')), grid,
    btn('discret', t('choose.more'), () => { suggestions = pickSuggestions(v.n); render(); }));
  const input = champ({ id: 'mot-secret', label: matchMedia('(min-width: 900px)').matches ? t('choose.inputLabel', { n: v.n }) : t('choose.or'), value: draftWord, placeholder: t('choose.inputLabel', { n: v.n }), max: 20, upper: true, error: v.wordError,
    onInput: (x) => { draftWord = x; }, onEnter: () => sendWord(draftWord) });
  const right = h('div', { class: 'col', style: 'gap:14px;--fb:400px' },
    h('div', { class: 'panneau saisie', style: 'gap:14px' }, h('h3', { class: 't-titre pc-seul', style: 'font-size:20px' }, 'ou écris ton mot'), input.el,
      btn('principal', t('choose.validate'), () => sendWord(draftWord), { plein: true }),
      btn('discret', '📖 Voir le sens de ce mot', () => { sensDemande = draftWord.trim(); render(); }, { plein: true }),
      sensDemande ? panneauSens(sensDemande, `Le sens de ${sensDemande.toUpperCase()}`) : null,
      h('p', { class: 't-aide pc-seul' }, 'Astuce : tape directement au clavier, puis Entrée.')),
    v.opponentReady ? h('p', { class: 't-aide t-centre tel-seul' }, t('choose.opponentReady', { name: opp })) : null,
    v.opponentReady ? h('div', { class: 'pc-seul' }, bandeau('succes', t('choose.opponentReady', { name: opp }))) : null);
  return screen({ title: 'Ton mot secret', back: { text: 'Quitter', onClick: () => { confirmQuit = true; render(); } }, pc: { text: 'Quitter', onClick: () => { confirmQuit = true; render(); } } },
    h('main', { class: 'contenu haut j1' }, left, right));
}

function J2(): HTMLElement {
  const v = view!;
  const opp = v.opponent ?? t('robot.name');
  const me = store.profil().name || 'Moi';
  const state = (L: string) => {
    const s = letterStatus(v.me, L);
    const free = v.yourTurn && !v.sending && !v.waiting;
    return s === 'found' ? 'trouvee' : s === 'missed' ? (v.coeurs && free ? 'doute' : 'ratee') : free ? 'libre' : 'desactivee';
  };
  const kb = h('div', { class: 'clavier a-clavier', role: 'group', 'aria-label': t('play.keyboard') });
  for (const L of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') kb.append(touche(L, state(L), () => guessLetter(L)));
  const msg = v.error ? bandeau('erreur', v.error) : v.announce ? bandeau(/^Bravo/.test(v.announce) ? 'succes' : 'info', v.announce) : bandeau('info', ' ');
  if (!v.error && !v.announce) msg.classList.add('vide');
  if (v.coeurs && !v.error && !v.announce && v.yourTurn) { msg.textContent = 'Astuce : une lettre ratée (?) peut être redemandée, si tu crois qu’on t’a menti.'; msg.classList.remove('vide'); }
  msg.classList.add('a-bandeau');
  const guess = champ({ id: 'mot-entier', label: t('play.tryWordLabel'), hideLabel: true, value: draftGuess, placeholder: t('play.tryWord'), max: 20, upper: true,
    onInput: (x) => { draftGuess = x; }, onEnter: guessWord });
  const essaisReste = v.essais ? Math.max(0, v.essais - v.myWrongWords) : null;
  guess.input.disabled = !v.yourTurn || !!v.waiting || essaisReste === 0;
  const essaisTxt = essaisReste === null ? null : h('p', { class: 't-aide compteur-essais', style: 'margin:4px 0 0;font-size:12px' },
    essaisReste ? `Essais pour le mot : ${essaisReste} sur ${v.essais}` : 'Plus d’essai pour le mot : continue avec des lettres.');
  const attente = v.waiting ? h('div', { class: 'attente', role: 'status' }, h('span', { class: 'points', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), `${opp} réfléchit à sa réponse pour le ${v.waiting}…`) : null;
  const coeursAdv = v.coeurs ? coeursLigne(v.coeurs, v.coeurs, `cœurs de mensonge de ${opp} (cachés)`, true) : null;
  const reste = Math.max(0, v.coeurs - v.myLies);
  const coeursMoi = v.coeurs ? h('div', { class: 'col', style: 'gap:2px' }, coeursLigne(v.coeurs, reste, 'Tes cœurs de mensonge'),
    h('p', { class: 't-aide compteur-mensonges' }, v.myLies ? `Tu as menti ${v.myLies > 1 ? `${v.myLies} fois` : 'une fois'} : ${reste ? `il te reste ${reste} ${reste > 1 ? 'mensonges' : 'mensonge'}.` : 'plus de mensonge possible.'}` : `Tu peux mentir ${v.coeurs > 1 ? `${v.coeurs} fois` : 'une fois'}.`)) : null;
  const r = store.reglages();
  const musiqueBtn = h('button', { class: 'btn discret petit-rond', type: 'button', 'aria-pressed': r.musique ? 'true' : 'false', title: r.musique ? 'Couper la musique' : 'Mettre la musique',
    'aria-label': r.musique ? 'Couper la musique' : 'Mettre la musique', onclick: () => { const on = !store.reglages().musique; store.setReglages({ musique: on }); musique(on, v.hot); render(); } }, r.musique ? '🎵' : '🔇');
  const chrono = partie.delai && v.yourTurn && !v.waiting ? minuteur('minuteur', resteTour()) : null;
  const moi = store.profil();
  const history = h('div', { class: 'panneau discret plat a-histo' }, h('p', { class: 't-libelle' }, 'Derniers coups'), lastMoves(v, me, opp));
  return screen({ title: 'Devine mon mot', back: { text: 'Quitter', onClick: () => { confirmQuit = true; render(); } }, pc: { text: 'Quitter', onClick: () => { confirmQuit = true; render(); } } },
    h('main', { class: 'jeu' },
      h('div', { class: 'ligne a-tour', style: 'justify-content:space-between;flex-wrap:wrap' },
        h('p', { class: 't-accent', 'aria-live': 'polite', style: 'margin:0' }, v.yourTurn ? t('play.yourTurn') : t('play.theirTurn', { name: opp })),
        h('div', { class: 'ligne', style: 'gap:6px' }, chrono, musiqueBtn)),
      h('section', { class: `a-adverse groupe${v.hot ? '' : ''}`, style: 'gap:8px' }, h('h2', { class: 't-libelle' }, t('play.guessTitle', { name: opp })), cases(v.me.revealed, 'L', 'g8-pc'), coeursAdv),
      attente ?? msg,
      h('div', { class: 'ligne a-proposer' }, h('div', { class: 'grand' }, guess.el, essaisTxt), btn('principal', t('play.propose'), guessWord, { disabled: !v.yourTurn || v.sending || essaisReste === 0 })),
      kb,
      h('p', { class: 't-aide a-astuce' }, 'Au clavier : tape une lettre pour la jouer, ou écris le mot puis Entrée.'),
      h('div', { class: 'pousse' }),
      h('div', { class: 'cote' },
        h('div', { class: 'joueurs a-joueurs panneau-pc' }, carteJoueur(me, v.me.moves, v.yourTurn, moi.avatar ?? ''), h('span', { class: 'contre' }, 'contre'),
          carteJoueur(opp, v.them.moves, !v.yourTurn, mode === 'robot' ? '🤖' : duelAvatars.them ?? '')),
        h('section', { class: 'panneau plat mon-mot a-monmot' },
        h('h2', { class: 't-libelle' }, t('play.theirProgress', { name: opp })), cases(v.them.revealed, 'S', v.hot ? 'chaud' : ''),
        h('p', { class: 't-aide' }, `Ton mot : ${(v.myWord ?? '').toUpperCase()}`), coeursMoi),
        history)));
}

/** Derniers coups (PC) : reconstitués à partir des lettres jouées des deux côtés. */
function lastMoves(v: GameView, me: string, opp: string): HTMLElement {
  const list = h('div', { class: 'liste' });
  const rows: [string, string, boolean][] = [];
  const a = v.me.played, b = v.them.played;
  for (let i = Math.max(a.length, b.length) - 1; i >= 0 && rows.length < 6; i--) {
    if (b[i]) rows.push([opp, b[i], v.them.revealed.includes(b[i])]);
    if (a[i] && rows.length < 6) rows.push([me, a[i], v.me.revealed.includes(a[i])]);
  }
  if (!rows.length) list.append(h('p', { class: 't-aide' }, 'Aucun coup pour l’instant.'));
  for (const [who, L, ok] of rows) list.append(h('div', { class: 'ligne coup' }, h('span', { style: 'font-weight:500' }, who), h('span', { class: ok ? 'ok' : 'rate' }, `${L} : ${ok ? 'trouvée' : 'absente'}`)));
  return list;
}

function J3(): HTMLElement {
  const v = view!;
  const end = v.end!;
  const opp = v.opponent ?? t('robot.name');
  const won = end.winner === 'you';
  const text = won ? (end.reason === 'found' ? t('result.win') : end.reason === 'forfeit' ? t('result.forfeit', { name: opp }) : t('result.left', { name: opp })) : end.reason === 'left' ? t('result.youLeft') : t('result.lose', { name: opp });
  return screen({ title: 'Fin de partie', back: { text: 'Menu', onClick: home }, pc: { text: 'Menu', onClick: home } },
    h('main', { class: 'contenu', style: 'gap:14px' },
      h('div', { class: 'col', style: 'align-items:center;gap:14px;--fb:560px;width:100%' },
        h('p', { class: 't-accent t-centre', style: won ? '' : 'color:var(--couleur-ink)', role: 'status' }, text),
        cheatBy ? bandeau('erreur', `Les réponses de ${cheatBy} ne correspondent pas à son mot : cette partie n’est pas valable et ne compte pas.`) : null,
        h('div', { class: 'panneau centre', style: 'width:100%;gap:8px' }, h('p', { class: 't-libelle' }, t('result.theirWord')), cases([...end.opponentWord.toUpperCase()], 'L', 'g8-pc')),
        h('div', { class: 'panneau discret plat centre', style: 'width:100%;gap:8px' }, h('p', { class: 't-libelle' }, t('result.yourWord')),
          cases([...end.yourWord.toUpperCase()], 'S')),
        end.opponentWord ? panneauSens(end.opponentWord, `Le sens de ${end.opponentWord.toUpperCase()}`) : null,
        end.yourWord ? panneauSens(end.yourWord, `Le sens de ton mot, ${end.yourWord.toUpperCase()}`) : null),
      h('div', { class: 'col remplit', style: 'gap:12px;--fb:320px;width:100%' },
        v.lies ? liesPanel(v.lies, opp) : null,
        h('div', { class: 'tuiles pc-col' }, tuile(String(end.yourMoves), 'coups (toi)'), tuile(String(end.opponentMoves), `coups (${opp})`), tuile(formatDurationShort(end.durationMs), 'durée')),
        h('div', { class: 'pousse tel-seul' }),
        mode === 'duel' && v.rematchAsked ? bandeau('info', t('result.rematchAsked', { name: opp })) : null,
        mode === 'duel' && rematchSent && !v.rematchAsked ? bandeau('info', t('result.rematchWaiting', { name: opp })) : null,
        btn('principal', t('result.rematch'), rematch, { plein: true, disabled: mode === 'duel' && rematchSent }), btn('secondaire', 'Menu', home, { plein: true }))));
}

function liesPanel(l: { yours: string[]; theirs: string[] }, opp: string): HTMLElement {
  const lst = (x: string[]) => x.map((c) => `« ${c} »`).join(', ');
  return h('div', { class: 'panneau plat mensonges', style: 'gap:6px;width:100%' },
    h('p', { class: 't-libelle' }, '🤥 Les mensonges de la partie'),
    h('p', { style: 'margin:0' }, l.theirs.length ? `${opp} t’a menti sur ${lst(l.theirs)}.` : `${opp} ne t’a pas menti.`),
    h('p', { style: 'margin:0' }, l.yours.length ? `Tu as menti sur ${lst(l.yours)}.` : 'Tu n’as pas menti.'));
}

function formatDurationShort(ms: number): string {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function J4(): HTMLElement {
  const p = problem ?? { title: 'Le dictionnaire n’a pas pu être chargé.', text: t('error.dictionary') };
  return screen({ title: 'Problème', back: null, pc: 'nav' },
    h('main', { class: 'contenu centre', style: 'gap:16px;max-width:560px;margin:0 auto' },
      h('div', { class: 'icone-pb', 'aria-hidden': 'true' }, '!'),
      h('h2', { class: 't-titre', style: 'font-size:22px' }, p.title), h('p', { class: 't-aide', style: 'font-size:15px' }, p.text),
      btn('principal', 'Réessayer', () => location.reload(), { plein: true })));
}

function A1(): HTMLElement {
  const rules = t('rules.body').split('|');
  const list = h('div', { class: 'panneau regles', style: 'gap:14px' });
  rules.forEach((r, i) => list.append(h('div', { class: 'regle' }, cases([String(i + 1)], 'S', '', `Règle ${i + 1}`), h('p', { style: 'margin:0' }, r))));
  const coeurs = h('div', { class: 'panneau regles', style: 'gap:10px' },
    h('p', { class: 't-libelle' }, '♥ Les cœurs de mensonge (option)'),
    ...[
      'Chaque joueur a des cœurs de mensonge : 1 cœur pour 4 ou 5 lettres, 2 pour 6 lettres, 3 pour 7 lettres et plus.',
      'Quand l’autre demande une lettre, c’est toi qui réponds. Dire la vérité ne coûte rien. Dire « non » alors que la lettre est dans ton mot coûte un cœur.',
      'Sans cœur, la question t’est quand même posée, mais tu ne peux plus que dire la vérité. Ton adversaire ne sait jamais s’il te reste des cœurs : le suspense reste entier.',
      'Tes cœurs et le nombre de fois où tu as menti sont affichés sous ton mot.',
      'Tu crois qu’on t’a menti ? Redemande la lettre ratée (touche marquée « ? ») : si elle apparaît, le menteur est démasqué.',
      'Les mensonges sont tous dévoilés à la fin. Proposer le mot entier reçoit toujours une réponse vraie.',
    ].map((x) => h('p', { style: 'margin:0' }, x)));
  return screen({ title: t('rules.title'), pc: 'nav', active: 'Règles' },
    h('main', { class: 'contenu' }, h('div', { class: 'col', style: '--fb:820px;gap:20px' }, h('h2', { class: 't-titre t-ecran grand' }, 'Comment on joue'), list, coeurs,
      h('div', { class: 'panneau regles', style: 'gap:10px' }, h('p', { class: 't-libelle' }, '⚙️ Les options de partie'),
        ...[
          'Langue des mots : français, 100 % français (sans les mots venus de l’anglais), anglais ou espagnol.',
          'Niveau des mots : simples, standards ou compliqués. Il change les mots proposés et celui du robot. Ton propre mot peut être n’importe quel mot du dictionnaire.',
          'Temps de réflexion : 1 ou 2 minutes par coup. Si le temps passe, tu passes ton tour ; pour une question, la vraie réponse part toute seule.',
          'Essais limités : 2 essais pour proposer le mot entier avec 4 ou 5 lettres, 3 avec 6 lettres, 4 avec 7 lettres et plus. Ensuite, on continue avec des lettres.',
          'Voix des mensonges : la voix annonce toujours les tours et les réponses. Si tu l’actives, elle dit aussi tes mensonges : à n’utiliser que si ton adversaire n’est pas à côté de toi.',
          'À la fin de la partie, le sens des deux mots s’affiche (Wiktionnaire, avec Internet). Tu peux aussi voir le sens de ton mot avant de le choisir.',
          'En duel, c’est celui qui crée la partie qui choisit. Celui qui rejoint voit les options en arrivant.',
        ].map((x) => h('p', { style: 'margin:0' }, x))),
      h('div', { class: 'pousse tel-seul' }), btn('principal', 'Compris', back, { plein: true, extra: 'tel-seul' }))));
}

/** Réglages : un menu, puis un écran par sujet (style, clair ou sombre, sons, robot, compte, sauvegarde). */
function A2(): HTMLElement {
  const r = store.reglages();
  const themeTxt = { auto: t('settings.themeAuto'), light: t('settings.themeLight'), dark: t('settings.themeDark') }[r.theme];
  const sons = [r.sounds && 'sons', r.clics && 'clics', r.musique && 'musique', voixDisponible && r.voix && 'voix'].filter(Boolean).join(', ') || 'tout est coupé';
  return screen({ title: t('settings.title'), pc: 'nav', active: 'Réglages' },
    h('main', { class: 'contenu haut', style: 'gap:14px' },
      h('div', { class: 'col', style: 'gap:10px;--fb:620px' },
        h('h2', { class: 't-titre t-ecran grand pc-seul' }, t('settings.title')),
        h('nav', { class: 'menu-reglages', 'aria-label': 'Réglages' },
          ligneMenu('🌓', 'Clair ou sombre', themeTxt, () => go('A2T')),
          ligneMenu('🎨', 'Style du jeu', NOMS_STYLES[r.style], () => go('A2S')),
          ligneMenu('🔊', 'Sons, musique et voix', sons.charAt(0).toUpperCase() + sons.slice(1), () => go('A2O')),
          ligneMenu('🤖', 'Difficulté du robot', LEVELS.find((x) => x.value === r.level)?.text ?? '', () => go('A2R')),
          cloud ? ligneMenu('👤', 'Compte', cloud.user ? `Connecté : ${cloud.user.email ?? ''}` : 'Se connecter ou créer un compte', () => go('C1')) : null,
          ligneMenu('🙂', 'Mon avatar', store.profil().avatar ? 'Changer d’avatar ou de photo' : 'Choisir un avatar ou une photo', () => go('S2')),
          ligneMenu('💾', 'Sauvegarde', 'Exporter ou importer tes parties', () => go('A2B')),
          ligneMenu('📖', 'Règles du jeu', 'Cœurs de mensonge et options', () => go('A1')),
          ligneMenu('ℹ️', 'À propos', `Version ${VERSION}`, () => go('A3')),
          cloud?.isAdmin ? ligneMenu('📊', 'Administration', 'Chiffres d’usage', () => go('ADM')) : null),
        h('p', { class: 't-aide', style: 'text-align:center' }, `Version ${VERSION}`))));
}

/** Gabarit d'un sous-écran des réglages. */
function sousReglage(title: string, ...body: (Node | null)[]): HTMLElement {
  return screen({ title, pc: 'nav', active: 'Réglages' },
    h('main', { class: 'contenu haut' }, h('div', { class: 'col', style: 'gap:14px;--fb:620px' },
      h('h2', { class: 't-titre t-ecran grand pc-seul' }, title), ...body,
      h('div', { class: 'pousse' }), btn('secondaire', 'Retour aux réglages', () => go('A2'), { plein: true }))));
}

function A2T(): HTMLElement {
  const r = store.reglages();
  const choix: { value: Theme; icone: string; text: string; aide: string }[] = [
    { value: 'light', icone: '☀️', text: 'Clair', aide: 'Fond clair, idéal en journée.' },
    { value: 'dark', icone: '🌙', text: 'Sombre', aide: 'Fond sombre, doux pour les yeux le soir.' },
    { value: 'auto', icone: '🌓', text: 'Automatique', aide: 'Suit le réglage de ton appareil.' },
  ];
  const liste = h('div', { class: 'themes', role: 'radiogroup', 'aria-label': 'Clair ou sombre' });
  for (const c of choix) liste.append(h('button', { class: `carte-theme ${c.value}`, type: 'button', role: 'radio', 'aria-checked': r.theme === c.value ? 'true' : 'false',
    onclick: () => { store.setReglages({ theme: c.value }); render(); } },
    h('span', { class: 'apercu', 'aria-hidden': 'true' }, c.icone), h('span', { class: 'titre' }, c.text), h('span', { class: 'detail' }, c.aide)));
  return sousReglage('Clair ou sombre', liste, h('p', { class: 't-aide' }, 'Chaque style du jeu a sa version claire et sa version sombre.'));
}

function A2S(): HTMLElement {
  const r = store.reglages();
  const styles = h('div', { class: 'styles', role: 'radiogroup', 'aria-label': 'Style du jeu' });
  for (const st of STYLES) styles.append(carteStyle(st, st === r.style, effectiveTheme(), () => { store.setReglages({ style: st }); render(); }));
  return sousReglage('Style du jeu', styles, h('p', { class: 't-aide', style: 'font-size:12px' }, 'L’aperçu change tout de suite. « Plat minimaliste » est le plus simple.'));
}

function A2O(): HTMLElement {
  const r = store.reglages();
  return sousReglage('Sons, musique et voix',
    h('div', { class: 'panneau plat', style: 'gap:12px;padding:12px 16px' },
      reglage('Sons du jeu', r.sounds, (sounds) => { store.setReglages({ sounds }); render(); }),
      reglage('Sons des boutons', r.clics, (clics) => { store.setReglages({ clics }); render(); }),
      reglage('Musique de fond', r.musique, (musiqueOn) => { store.setReglages({ musique: musiqueOn }); render(); }, ['Activée', 'Désactivée']),
      voixDisponible ? reglage('Voix', r.voix, (voix) => { store.setReglages({ voix }); if (voix) { reveillerAudio(); parler('voix-on', true, true); } render(); }, ['Activée', 'Désactivée']) : null,
      options('Volume des sons et de la musique', VOLUMES, r.volume, (v) => { store.setReglages({ volume: v }); volume(v); reveillerAudio(); playSound('found', true); render(); }),
      canVibrate ? reglage('Vibrations', r.vibrations, (vibrations) => { store.setReglages({ vibrations }); render(); }) : null),
    h('p', { class: 't-aide' }, 'La musique joue pendant la partie et accélère quand ça devient chaud. Tu peux aussi la couper pendant la partie avec le bouton 🎵.'),
    voixDisponible ? null : h('p', { class: 't-aide' }, 'La voix n’est pas disponible sur cet appareil : les annonces s’affichent à l’écran.'),
    btn('secondaire', 'Essayer les sons', () => { reveillerAudio(); playSound('found', true); setTimeout(() => playSound('win', true), 400); if (r.voix) parler('essai', true, true); musique(false); musique(r.musique); setTimeout(() => { if (route !== 'J') musique(false); }, 4000); }, { plein: true }));
}

function A2R(): HTMLElement {
  const r = store.reglages();
  const aide: Record<Level, string> = { easy: 'Le robot joue un peu au hasard.', medium: 'Le robot réfléchit, sans être imbattable.', hard: 'Le robot choisit toujours la meilleure lettre.' };
  return sousReglage('Difficulté du robot',
    options(t('settings.level'), LEVELS, r.level, (level) => { store.setReglages({ level }); render(); }),
    h('p', { class: 't-aide' }, aide[r.level]),
    h('p', { class: 't-aide' }, 'Le niveau des mots (simples, standards, compliqués) se choisit au moment de créer la partie.'));
}

function A2B(): HTMLElement {
  const file = h('input', { type: 'file', accept: '.json,application/json', class: 'sr-only', id: 'import' });
  file.addEventListener('change', () => void importBackup(file));
  return sousReglage('Sauvegarde',
    h('div', { class: 'panneau plat', style: 'gap:8px' },
      h('p', { class: 't-aide' }, 'Exporte une sauvegarde avant de désinstaller l’appli ou de la mettre à jour.'),
      notice ? bandeau(notice.type, notice.text) : null,
      h('div', { class: 'ligne', style: 'flex-wrap:wrap' }, btn('secondaire', 'Exporter', () => void exportBackup()), btn('secondaire', 'Importer', () => file.click())), file));
}

/** Connexion : un écran à part, seulement pour le compte. */
function C1(): HTMLElement {
  return screen({ title: 'Mon compte', pc: 'nav' },
    h('main', { class: 'contenu haut' }, h('div', { class: 'col', style: 'gap:14px;--fb:520px' },
      h('h2', { class: 't-titre t-ecran grand pc-seul' }, 'Mon compte'),
      notice && route === 'C1' ? bandeau(notice.type, notice.text) : null,
      accountPanel(),
      cloud?.user && apresConnexion ? btn('principal', 'Continuer', () => { const r = apresConnexion!; apresConnexion = null; go(r, true); }, { plein: true }) : null)));
}

async function exportBackup(): Promise<void> {
  const name = `devine-mon-mot-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
  const json = store.exportJson();
  try {
    if (isTauri) {
      // Appli Windows ou Android : fenêtre « Enregistrer sous » du système.
      const { save } = await import('@tauri-apps/plugin-dialog');
      const { writeTextFile } = await import('@tauri-apps/plugin-fs');
      const path = await save({ defaultPath: name, filters: [{ name: 'Sauvegarde Devine mon mot', extensions: ['json'] }] });
      if (!path) return;
      await writeTextFile(path, json);
      notice = { type: 'succes', text: 'Sauvegarde enregistrée.' };
    } else {
      const blob = new Blob([json], { type: 'application/json' });
      const a = h('a', { href: URL.createObjectURL(blob), download: name });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      notice = { type: 'succes', text: 'Sauvegarde exportée dans ton dossier Téléchargements.' };
    }
  } catch (e) {
    notice = { type: 'erreur', text: 'La sauvegarde n’a pas pu être enregistrée. ' + (e instanceof Error ? e.message : String(e)) };
  }
  render();
}
async function importBackup(input: HTMLInputElement): Promise<void> {
  const f = input.files?.[0];
  if (!f) return;
  try {
    if (f.size > 5_000_000) throw new Error('Ce fichier est trop gros pour être une sauvegarde.');
    const res = store.importJson(await f.text());
    notice = { type: 'succes', text: `Sauvegarde importée : ${res.added} fiche(s) ajoutée(s), ${res.updated} mise(s) à jour.` };
  } catch (e) {
    notice = { type: 'erreur', text: e instanceof Error ? e.message : 'Import impossible.' };
  }
  render();
}

/** Réglages > Compte et synchronisation (non dessiné dans Figma : même style que les panneaux). */
function accountPanel(): HTMLElement {
  const box = h('div', { class: 'panneau plat compte', style: 'gap:10px' }, h('p', { class: 't-libelle' }, 'Compte et synchronisation'));
  if (!cloud) {
    box.append(h('p', { style: 'margin:0;font-size:14px' }, 'Sur cet appareil seulement.'),
      h('p', { class: 't-aide' }, 'La connexion n’est pas encore branchée sur cette version (configuration Firebase vide).'));
    return box;
  }
  const u = cloud.user;
  if (cloud.info) { account.info = cloud.info; cloud.info = null; }
  if (account.info) box.append(bandeau('succes', account.info));
  if (u) {
    box.append(
      h('p', { style: 'margin:0;font-size:14px;overflow-wrap:anywhere' }, `Connecté : ${u.email ?? ''}`),
      h('div', { class: 'ligne' }, syncPoint(), h('span', { class: 't-aide' }, cloudMod?.SYNC_TEXT[cloud.state] ?? '')),
      h('p', { class: 't-aide' }, 'Tes parties et réglages se retrouvent sur tous tes appareils connectés à ce compte.'),
      h('div', { class: 'ligne', style: 'flex-wrap:wrap' },
        btn('secondaire', 'Se déconnecter', () => { confirmLogout = true; render(); }),
        cloud.isAdmin ? btn('secondaire', 'Administration', () => go('ADM')) : null),
      h('p', { class: 't-aide', style: 'font-size:11px;overflow-wrap:anywhere' }, `Identifiant du compte : ${u.uid}`));
    return box;
  }
  const email = champ({ id: 'email', label: 'Adresse e-mail', value: account.email, max: 120, placeholder: 'toi@exemple.fr', onInput: (v) => { account.email = v; } });
  email.input.type = 'email'; email.input.autocapitalize = 'none'; email.input.autocomplete = 'email';
  const pass = champ({ id: 'mdp', label: 'Mot de passe (6 caractères ou plus)', value: account.password, max: 100, onInput: (v) => { account.password = v; }, onEnter: () => void doAuth('in') });
  pass.input.type = 'password'; pass.input.autocomplete = 'current-password';
  box.append(h('p', { class: 't-aide' }, 'Avec un compte, tes parties se synchronisent entre ton PC et ton téléphone, et tu peux jouer en duel en ligne.'));
  if (account.error) box.append(bandeau('erreur', account.error));
  box.append(
    email.el, pass.el,
    h('div', { class: 'ligne', style: 'flex-wrap:wrap' },
      btn('principal', busy ? 'Connexion…' : 'Se connecter', () => void doAuth('in'), { disabled: busy }),
      btn('secondaire', 'Créer un compte', () => void doAuth('up'), { disabled: busy })),
    btn('discret', 'Mot de passe oublié', () => void doAuth('reset')));
  return box;
}

async function doAuth(kind: 'in' | 'up' | 'reset'): Promise<void> {
  if (!cloud || !cloudMod || busy) return;
  account.error = null; account.info = null;
  if (!account.email.includes('@')) { account.error = 'Écris ton adresse e-mail.'; render(); return; }
  busy = true; render();
  try {
    if (kind === 'in') await cloud.signIn(account.email, account.password);
    else if (kind === 'up') await cloud.signUp(account.email, account.password);
    else { await cloud.resetPassword(account.email); account.info = 'Un e-mail pour choisir un nouveau mot de passe vient de partir.'; }
    account.password = '';
    // Connecté : on repart là où on allait (duel, accueil…).
    if (kind !== 'reset' && apresConnexion && route === 'C1') { const r = apresConnexion; apresConnexion = null; busy = false; go(r, true); return; }
  } catch (e) {
    account.error = cloudMod.authErrorText(e);
  }
  busy = false;
  render();
}

function logoutDialog(): HTMLElement {
  return h('div', { class: 'voile', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'd-titre' },
    h('div', { class: 'panneau' }, h('h2', { class: 't-titre', id: 'd-titre', style: 'font-size:20px' }, 'Se déconnecter ?'),
      h('p', { style: 'margin:0' }, 'Rien n’est effacé : tes parties restent sur ton compte et sur cet appareil. Tu les retrouveras en te reconnectant.'),
      h('div', { class: 'ligne', style: 'justify-content:flex-end;flex-wrap:wrap' },
        btn('secondaire', 'Annuler', () => { confirmLogout = false; render(); }),
        btn('principal', 'Se déconnecter', () => { confirmLogout = false; leaveGame(); void cloud?.signOut(); render(); }))));
}

/** Espace administrateur (non dessiné dans Figma). Visible seulement pour un compte administrateur. */
function ADM(): HTMLElement {
  if (!cloud?.isAdmin) return A2();
  const st = admin.stats;
  const n = (x: number | undefined) => (x === undefined ? '…' : String(x));
  const liste = (rec: Record<string, number> | undefined) => {
    const d = h('div', { class: 'liste' });
    const rows = Object.entries(rec ?? {}).sort((a, b) => b[1] - a[1]);
    if (!rows.length) d.append(h('p', { class: 't-aide' }, 'Aucune donnée.'));
    for (const [k, v] of rows) d.append(h('div', { class: 'ligne', style: 'justify-content:space-between' }, h('span', {}, k), h('span', { style: 'font-weight:600' }, String(v))));
    return d;
  };
  const errs = h('div', { class: 'liste' });
  if (st && !st.erreurs.length) errs.append(h('p', { class: 't-aide' }, 'Aucun problème signalé.'));
  for (const e of st?.erreurs ?? []) errs.append(h('div', { style: 'font-size:13px;overflow-wrap:anywhere' },
    h('span', { class: 't-aide' }, `${e.at ? new Date(e.at).toLocaleString('fr-FR') : ''} · ${e.platform} ${e.version}`), h('br'), e.message));
  return screen({ title: 'Administration', pc: 'nav' },
    h('main', { class: 'contenu haut', style: 'gap:14px' },
      h('div', { class: 'col', style: 'gap:12px;--fb:620px' },
        h('h2', { class: 't-titre t-ecran grand pc-seul' }, 'Administration'),
        admin.error ? bandeau('erreur', admin.error) : null,
        h('p', { class: 't-libelle' }, 'Joueurs'),
        h('div', { class: 'tuiles', style: '--tcols:2' }, tuile(n(st?.connectes), 'connectés maintenant'), tuile(n(st?.actifsJour), 'actifs aujourd’hui'),
          tuile(n(st?.actifsSemaine), 'actifs sur 7 jours'), tuile(n(st?.comptes), 'comptes au total'), tuile(n(st?.nouveauxSemaine), 'nouveaux sur 7 jours'), tuile(n(st?.partiesJouees), 'parties enregistrées')),
        h('p', { class: 't-libelle' }, 'Duels en ligne'),
        h('div', { class: 'tuiles', style: '--tcols:2' }, tuile(n(st?.duelsEnCours), 'en cours'), tuile(n(st?.duelsEnAttente), 'en attente d’un ami'),
          tuile(n(st?.duelsFinisSemaine), 'terminés sur 7 jours'), tuile(n(st?.abandonsSemaine), 'abandons sur 7 jours'),
          tuile(st?.dureeMoyenneMs ? formatDurationShort(st.dureeMoyenneMs) : '–', 'durée moyenne'))),
      h('div', { class: 'col', style: 'gap:14px;--fb:340px' },
        h('div', { class: 'panneau plat', style: 'gap:8px' }, h('p', { class: 't-libelle' }, 'Appareils (actifs sur 30 jours)'), liste(st?.plateformes)),
        h('div', { class: 'panneau plat', style: 'gap:8px' }, h('p', { class: 't-libelle' }, 'Versions de l’appli utilisées'), liste(st?.versions),
          h('p', { class: 't-aide' }, `Version la plus récente : ${VERSION}`)),
        h('div', { class: 'panneau plat', style: 'gap:8px' }, h('p', { class: 't-libelle' }, 'Derniers problèmes signalés'), errs),
        h('div', { class: 'panneau discret plat', style: 'gap:6px' }, h('p', { class: 't-libelle' }, 'Offre gratuite Firebase'),
          h('p', { class: 't-aide' }, 'Par jour : 50 000 lectures, 20 000 écritures, 20 000 suppressions. 1 Gio stocké. Le détail est dans la console Firebase, rubrique Utilisation et facturation.'),
          h('p', { class: 't-aide' }, st ? `Cette page a utilisé environ ${st.lectures} lectures. Mis à jour à ${new Date(st.at).toLocaleTimeString('fr-FR')}.` : 'Chargement…')),
        btn('principal', admin.loading ? 'Chargement…' : 'Actualiser', () => void loadAdmin(), { plein: true, disabled: admin.loading }))));
}

async function loadAdmin(): Promise<void> {
  if (!cloud?.isAdmin || admin.loading) return;
  admin.loading = true; admin.error = null; render();
  try {
    const m = await import('./sync/admin.js');
    admin.stats = await m.loadAdminStats(cloud.db);
  } catch {
    admin.error = 'Les chiffres n’ont pas pu être lus. Vérifie la connexion et les règles de sécurité.';
  }
  admin.loading = false;
  if (route === 'ADM') render();
}

function A3(): HTMLElement {
  const blocks: [string, string][] = [['Le jeu', t('about.body')], ['Dictionnaire', t('about.dict')], ['Polices', 'Poppins, Alfa Slab One, Caveat et Fredoka, sous licence SIL Open Font License 1.1.'], ['Version', `${VERSION} (${isAndroid ? 'Android' : isTauri ? 'Windows' : 'navigateur'})`]];
  return screen({ title: t('about.title'), pc: 'nav' },
    h('main', { class: 'contenu' }, h('div', { class: 'col', style: '--fb:820px' }, h('h2', { class: 't-titre t-ecran grand' }, t('about.title')),
      h('div', { class: 'apropos' }, ...blocks.map(([l, x]) => h('div', { class: 'panneau plat', style: 'gap:6px' }, h('p', { class: 't-libelle' }, l), h('p', { style: 'margin:0;font-size:14px;overflow-wrap:anywhere' }, x)))))));
}

function S1(): HTMLElement {
  const p = store.profil();
  const parties = store.parties();
  const s = stats(parties);
  const r = store.reglages();
  const name = p.name.trim() || 'Joueur';
  const recent = h('div', { class: 'panneau discret plat pc-seul', style: 'gap:6px' }, h('p', { class: 't-libelle' }, 'Dernières parties'),
    ...(parties.length ? parties.slice(0, 5).map((g) => h('div', { class: 'ligne', style: 'justify-content:space-between;font-size:14px' },
      h('span', { style: 'font-weight:500' }, g.data.mode === 'robot' ? `Contre le robot (${LEVELS.find((x) => x.value === g.data.level)?.text.toLowerCase() ?? ''})` : `Contre ${g.data.opponent}`),
      h('span', { class: g.data.won ? 'ok' : 'rate' }, `${g.data.won ? 'gagnée' : 'perdue'} en ${g.data.myMoves} coups`))) : [h('p', { class: 't-aide' }, 'Aucune partie pour l’instant.')]));
  return screen({ title: 'Mon profil', pc: 'nav', active: 'Profil' },
    h('main', { class: 'contenu haut', style: 'gap:14px' },
      h('div', { class: 'col', style: 'gap:14px;--fb:380px' },
        h('div', { class: 'panneau-pc', style: 'display:flex;flex-direction:column;gap:14px' },
          h('div', { class: 'ligne', style: 'gap:14px' },
            h('button', { class: 'avatar-bouton', type: 'button', 'aria-label': 'Changer mon avatar', onclick: () => go('S2') }, avatarEl(p.avatar, name), h('span', { class: 'crayon', 'aria-hidden': 'true' }, '✎')),
            h('div', {}, h('p', { class: 't-titre', style: 'font-size:22px' }, name),
              h('p', { class: 't-aide' }, cloud?.user ? `Connecté : ${cloud.user.email ?? ''}` : 'Sur cet appareil seulement, sans compte.'),
              btn('discret', 'Changer d’avatar', () => go('S2')))),
          champ({ id: 'prenom-profil', label: t('setup.name'), value: p.name, max: 20, placeholder: t('setup.namePlaceholder'), onInput: (v) => store.setProfil({ name: v.slice(0, 20) }) }).el,
          cloud && !cloud.user ? btn('secondaire', 'Se connecter', () => { apresConnexion = 'S1'; go('C1'); }) : null),
        h('p', { class: 't-libelle tel-seul' }, 'Mes parties'),
        h('div', { class: 'tuiles tel-seul', style: '--tcols:2' }, ...statTiles(s)),
        h('p', { class: 't-libelle tel-seul' }, 'Mon apparence'),
        h('div', { class: 'panneau plat', style: 'gap:12px;padding:12px 16px' }, h('p', { class: 't-libelle pc-seul' }, 'Mon apparence'),
          appearance('Style', NOMS_STYLES[r.style], 'A2S'), appearance('Thème', { auto: t('settings.themeAuto'), light: t('settings.themeLight'), dark: t('settings.themeDark') }[r.theme], 'A2T'))),
      h('div', { class: 'col', style: 'gap:14px;--fb:600px' },
        h('h2', { class: 't-titre t-ecran grand pc-seul' }, 'Mes parties'),
        h('div', { class: 'tuiles pc-seul', style: '--tcols:2' }, ...statTiles(s)),
        recent,
        h('div', { class: 'pousse tel-seul' }),
        parties.length ? btn('discret', 'Effacer mes statistiques', () => { if (window.confirm('Effacer toutes tes statistiques ? Cette action ne peut pas être annulée.')) { store.clearParties(); render(); } }, { plein: true }) : null)));
}
const statTiles = (s: ReturnType<typeof stats>) => [tuile(String(s.played), 'parties jouées'), tuile(String(s.wins), 'victoires'), tuile(String(s.streak), 'victoires de suite'), tuile(s.best === null ? '–' : String(s.best), 'coups au mieux')];
const appearance = (l: string, v: string, r: Route) => h('div', { class: 'ligne', style: 'gap:8px' }, h('span', { class: 'grand', style: 'font-weight:500' }, l), h('span', { class: 't-aide', style: 'font-size:14px' }, v), btn('discret', 'Changer', () => go(r)));

const AVATARS = ['🦊', '🐼', '🐸', '🐯', '🦁', '🐨', '🐙', '🦄', '🐝', '🐢', '🦉', '🐧', '🐳', '🦖', '🐱', '🐶', '🐵', '🐰', '🌟', '🍀', '🔥', '⚡', '👑', '🎩'];
let avatarErreur: string | null = null;
/** Choix de l'avatar : un emoji, ou une photo réduite sur l'appareil (128 × 128). */
function S2(): HTMLElement {
  const p = store.profil();
  const grille = h('div', { class: 'grille-avatars', role: 'radiogroup', 'aria-label': 'Avatars' });
  for (const a of AVATARS) grille.append(h('button', { class: 'choix-avatar', type: 'button', role: 'radio', 'aria-checked': p.avatar === a ? 'true' : 'false', 'aria-label': `Avatar ${a}`,
    onclick: () => { store.setProfil({ avatar: a }); render(); } }, a));
  const file = h('input', { type: 'file', accept: 'image/*', class: 'sr-only', id: 'photo' });
  file.addEventListener('change', () => void choisirPhoto(file));
  return screen({ title: 'Mon avatar', pc: 'nav', active: 'Profil' },
    h('main', { class: 'contenu haut' }, h('div', { class: 'col', style: 'gap:14px;--fb:620px;align-items:stretch' },
      h('h2', { class: 't-titre t-ecran grand pc-seul' }, 'Mon avatar'),
      h('div', { class: 'centre col', style: 'align-items:center;gap:6px' }, avatarEl(p.avatar, p.name || 'Joueur', 'geant'), h('p', { class: 't-aide' }, 'Ton avatar apparaît dans la partie, à côté de ton prénom.')),
      avatarErreur ? bandeau('erreur', avatarErreur) : null,
      h('p', { class: 't-libelle' }, 'Choisis un avatar'), grille,
      h('p', { class: 't-libelle' }, 'Ou mets ta photo'),
      h('div', { class: 'ligne', style: 'flex-wrap:wrap' }, btn('secondaire', '📷 Choisir une photo', () => file.click()),
        p.avatar ? btn('discret', 'Revenir à mon initiale', () => { store.setProfil({ avatar: '' }); render(); }) : null), file,
      h('p', { class: 't-aide', style: 'font-size:12px' }, 'La photo est réduite sur ton appareil. En duel, ton adversaire la voit pendant la partie.'),
      h('div', { class: 'pousse' }), btn('principal', 'C’est bon', back, { plein: true }))));
}
async function choisirPhoto(input: HTMLInputElement): Promise<void> {
  const f = input.files?.[0];
  avatarErreur = null;
  if (!f) return;
  try {
    if (!f.type.startsWith('image/')) throw new Error('Choisis une image (photo JPEG ou PNG).');
    const img = await createImageBitmap(f);
    const c = document.createElement('canvas');
    let taille = 128, data = '';
    for (const q of [0.8, 0.65, 0.5]) {
      c.width = c.height = taille;
      const side = Math.min(img.width, img.height);
      c.getContext('2d')!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, taille, taille);
      data = c.toDataURL('image/jpeg', q);
      if (data.length <= 16_000) break;
      taille = 96;
    }
    if (data.length > 16_000) throw new Error('Cette photo n’a pas pu être réduite assez. Essaie une autre.');
    store.setProfil({ avatar: data });
  } catch (e) {
    avatarErreur = e instanceof Error ? e.message : 'Cette photo n’a pas pu être lue.';
  }
  render();
}

/** Cœurs de mensonge : l'adversaire demande une lettre, je réponds (vérité ou mensonge). */
function questionDialog(): HTMLElement {
  const v = view!;
  const q = v.question!;
  const opp = v.opponent ?? t('robot.name');
  const word = normalize(v.myWord ?? '');
  const present = word.includes(q.letter);
  const left = v.coeurs - v.myLies;
  const lettres = [...(v.myWord ?? '').toUpperCase()];
  const mot = h('div', { class: 'cases S' , role: 'img', 'aria-label': `Ton mot : ${lettres.join('')}` },
    ...lettres.map((l, i) => h('div', { class: `case lettre${word[i] === q.letter ? ' visee' : ''}` }, h('b', {}, l))));
  return h('div', { class: 'voile question', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'qa-titre' },
    h('div', { class: 'panneau centre' },
      h('div', { class: 'bulle', 'aria-hidden': 'true' }, '🗣️'),
      h('h2', { class: 't-titre', id: 'qa-titre', style: 'font-size:20px;text-align:center' }, `${opp} demande : y a-t-il un « ${q.letter} » dans ton mot ?`),
      mot,
      coeursLigne(v.coeurs, left, 'Tes cœurs de mensonge'),
      h('p', { class: 'compteur-mensonges', style: 'text-align:center;margin:0' }, v.myLies
        ? `Tu as déjà menti ${v.myLies > 1 ? `${v.myLies} fois` : 'une fois'}. ${left ? `Il te reste ${left} ${left > 1 ? 'cœurs' : 'cœur'}.` : 'Tu n’as plus de cœur.'}`
        : `Tu n’as pas encore menti. ${left > 1 ? `Tu as ${left} cœurs.` : 'Tu as 1 cœur.'}`),
      present
        ? h('p', { class: 't-aide', style: 'text-align:center' }, left ? `Le ${q.letter} est dans ton mot. Dis la vérité, ou mens pour un cœur.` : `Le ${q.letter} est dans ton mot. Sans cœur, tu dois dire la vérité.`)
        : h('p', { class: 't-aide', style: 'text-align:center' }, `Il n’y a pas de ${q.letter} dans ton mot : tu ne peux que dire non.`),
      h('p', { class: 't-aide', style: 'text-align:center;font-size:12px' }, `${opp} ne sait pas combien de cœurs il te reste.`),
      partie.delai ? minuteur('minuteur-q', resteQuestion()) : null,
      h('div', { class: 'col', style: 'gap:10px;width:100%' },
        ...(present
          ? [btn('principal', 'Oui, il y est (vérité)', () => answerLetter(false), { plein: true }),
             left ? btn('secondaire', `Non… (mensonge, −1 ♥)`, () => answerLetter(true), { plein: true, extra: 'mentir' }) : null]
          : [btn('principal', 'Non, il n’y est pas', () => answerLetter(false), { plein: true })]))));
}

/** Rangée de cœurs : pleins pour ceux qui restent. */
function coeursLigne(total: number, left: number, label: string, cache = false): HTMLElement {
  const row = h('div', { class: 'coeurs', role: 'img', 'aria-label': cache ? `${label} : ${total} au départ` : `${label} : ${left} sur ${total}` });
  for (let i = 0; i < total; i++) row.append(h('span', { class: cache ? 'coeur cache' : i < left ? 'coeur' : 'coeur perdu', 'aria-hidden': 'true' }, cache ? '♥' : i < left ? '♥' : '♡'));
  row.append(h('span', { class: 't-aide' }, label));
  return row;
}

function toastEl(): HTMLElement {
  const x = toast!;
  return h('div', { class: `toast ${x.kind}`, role: 'status', 'aria-live': 'polite' }, h('span', { class: 'emoji', 'aria-hidden': 'true' }, x.emoji), h('span', {}, x.text));
}

function quitDialog(): HTMLElement {
  return h('div', { class: 'voile', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'q-titre' },
    h('div', { class: 'panneau' }, h('h2', { class: 't-titre', id: 'q-titre', style: 'font-size:20px' }, 'Quitter la partie ?'),
      h('p', { style: 'margin:0' }, mode === 'duel' ? 'La partie en cours sera perdue : ton adversaire gagnera.' : 'La partie en cours sera perdue.'),
      h('div', { class: 'ligne', style: 'justify-content:flex-end;flex-wrap:wrap' }, btn('secondaire', 'Continuer', () => { confirmQuit = false; render(); }), btn('principal', 'Quitter', () => { leaveGame(); view = null; go('E2'); }))));
}

// ---------- Démarrage ----------
/** Firebase n'est chargé que si la configuration est remplie (sinon : appli locale). */
async function startCloud(): Promise<void> {
  const emu = import.meta.env.VITE_EMULATEUR === '1';
  const config: SyncConfig | null = syncConfig ?? (emu ? { apiKey: 'demo-key', authDomain: 'demo-devine-mon-mot.firebaseapp.com', projectId: 'demo-devine-mon-mot', appId: 'demo' } : null);
  if (!config) return;
  try {
    cloudMod = await import('./sync/cloud.js');
    duelMod = await import('./duel/session.js');
    cloud = new cloudMod.Cloud(store, { config, platform: PLATFORM, version: VERSION, ...(emu && { emulator: { auth: 'http://127.0.0.1:9099', firestoreHost: '127.0.0.1', firestorePort: 8080 } }) });
    cloud.onChange(() => { if (route !== 'J') render(); else if (!cloud?.user && mode === 'duel') render(); });
    window.addEventListener('error', (e) => cloud?.report(String(e.message ?? e)));
    window.addEventListener('unhandledrejection', (e) => cloud?.report(String((e.reason as Error)?.message ?? e.reason)));
    render();
  } catch {
    cloud = null;
  }
}

async function boot(): Promise<void> {
  history.replaceState({ r: 'E1' }, '');
  render();
  try {
    dictionary = await loadDict('fr');
    go('E2', true);
    void startCloud();
    const code = new URLSearchParams(location.search).get('code')?.toUpperCase() ?? '';
    if (/^[A-Z]{4}$/.test(code)) { joinCode = code; go('D3'); }
  } catch {
    problem = { title: 'Le dictionnaire n’a pas pu être chargé.', text: t('error.dictionary') };
    go('J4', true);
  }
}
void boot();

// Pour les tests et les captures (pas d'effet dans l'usage normal).
(window as unknown as { __dmm: unknown }).__dmm = { store, go, get view() { return view; }, set view(v) { view = v; }, render, formatDuration };
