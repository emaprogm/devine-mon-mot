/**
 * Ambiance du jeu : voix (synthèse vocale de l'appareil), musique de fond générée
 * sur place (aucun fichier, aucun droit d'auteur) et petits bruitages.
 * Tout est facultatif : si l'appareil ne sait pas faire, le jeu continue en silence.
 */
let ctx: AudioContext | null = null;
/** Sortie commune : volume réglable, puis un compresseur qui fait sonner fort sans saturer. */
let sortie: GainNode | null = null;
const NIVEAU = { doux: 0.45, normal: 0.8, fort: 1.4 } as const;
let niveau: number = NIVEAU.fort;
const audio = (): AudioContext | null => {
  if (typeof AudioContext === 'undefined') return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    if (!sortie) {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 6; comp.attack.value = 0.002; comp.release.value = 0.15;
      sortie = ctx.createGain();
      sortie.gain.value = niveau;
      sortie.connect(comp).connect(ctx.destination);
    }
    return ctx;
  } catch { return null; }
};
/** Change le volume des sons et de la musique. */
export function volume(v: keyof typeof NIVEAU): void {
  niveau = NIVEAU[v] ?? NIVEAU.fort;
  if (sortie && ctx) sortie.gain.setTargetAtTime(niveau, ctx.currentTime, 0.05);
}

// ---------- Voix ----------
// Voix enregistrées à l'avance (dossier public/voix, fabriquées par outils/voix/fabriquer.py).
// Elles passent par le même chemin que les sons : elles marchent partout où le son marche,
// y compris dans l'appli Android, qui n'a pas de synthèse vocale.
export const voixDisponible = typeof AudioContext !== 'undefined';
export type Phrase = 'tour' | 'joue' | 'temps-moi' | 'temps-lui' | 'demasque-lui' | 'demasque-moi' | 'oui' | 'non'
  | 'mensonge-0' | 'mensonge-1' | 'mensonge-2' | 'chaud' | 'gagne' | 'quitte' | 'perdu' | 'voix-on' | 'essai' | `demande-${string}`;
/** Phrase « Ton adversaire demande s'il y a la lettre … » pour une lettre (A à Z, Ñ). */
export const demande = (lettre: string): Phrase => `demande-${lettre === 'Ñ' ? 'NN' : lettre.toUpperCase()}`;
const tampons = new Map<string, Promise<AudioBuffer | null>>();
function charger(a: AudioContext, cle: string): Promise<AudioBuffer | null> {
  let p = tampons.get(cle);
  if (!p) {
    p = fetch(`./voix/${cle}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((buf) => a.decodeAudioData(buf)).catch(() => { tampons.delete(cle); return null; });
    tampons.set(cle, p);
  }
  return p;
}
/** Prépare les phrases les plus fréquentes pour qu'elles partent sans attendre. */
export function prechargerVoix(): void {
  const a = audio();
  if (a) for (const c of ['tour', 'oui', 'non', 'temps-moi', 'temps-lui']) void charger(a, c);
}
let file: Phrase[] = [];
let enCours: AudioBufferSourceNode | null = null;
let occupe = false;
async function suivante(): Promise<void> {
  if (occupe) return;
  const cle = file.shift();
  const a = audio();
  if (!cle || !a || !sortie) return;
  occupe = true;
  const b = await charger(a, cle);
  if (!b) { occupe = false; void suivante(); return; }
  const src = a.createBufferSource();
  src.buffer = b;
  const g = a.createGain();
  g.gain.value = 1.6;
  src.connect(g).connect(sortie);
  enCours = src;
  baisserMusique(true);
  src.onended = () => {
    if (enCours !== src) return;
    enCours = null; occupe = false;
    if (!file.length) baisserMusique(false);
    void suivante();
  };
  src.start();
}
/** Dit une phrase enregistrée. Elle attend la fin de la précédente ; `couper` la remplace. */
export function parler(cle: Phrase, actif: boolean, couper = false): void {
  if (!actif || !voixDisponible) return;
  if (couper) taire();
  if (file.length > 3) file.shift(); // on ne laisse pas la voix prendre du retard sur le jeu
  file.push(cle);
  void suivante();
}
export function taire(): void {
  file = [];
  const s = enCours;
  enCours = null; occupe = false;
  try { s?.stop(); } catch { /* déjà arrêtée */ }
  baisserMusique(false);
}

// ---------- Bruitages ----------
export type Bruit = 'found' | 'missed' | 'win' | 'lose' | 'ask' | 'lie' | 'exposed' | 'hot' | 'clic' | 'touche' | 'tic' | 'temps';
const NOTES: Record<Bruit, [number, number][]> = {
  // [fréquence, durée en secondes]
  found: [[660, 0.12], [880, 0.16]],
  missed: [[220, 0.18]],
  win: [[523, 0.12], [659, 0.12], [784, 0.12], [1047, 0.3]],
  lose: [[330, 0.18], [262, 0.3]],
  ask: [[587, 0.1], [740, 0.14]],
  lie: [[392, 0.1], [311, 0.1], [262, 0.22]],
  exposed: [[784, 0.08], [622, 0.08], [784, 0.08], [622, 0.2]],
  hot: [[440, 0.08], [554, 0.08], [659, 0.08], [880, 0.2]],
  clic: [[1100, 0.06]],
  touche: [[880, 0.07]],
  tic: [[1500, 0.08]],
  temps: [[330, 0.12], [330, 0.12], [262, 0.3]],
};
// Volumes d'avant 1.2.3 trop bas (0,035 à 0,09) : presque inaudibles sur un haut-parleur de téléphone.
const VOLUME: Partial<Record<Bruit, number>> = { lie: 0.22, exposed: 0.22, clic: 0.3, touche: 0.35, tic: 0.3 };

/**
 * Les appareils (Android surtout) n'autorisent le son qu'après un geste de l'utilisateur :
 * on « réveille » l'audio au premier toucher, puis la musique peut démarrer à tout moment.
 */
export function reveillerAudio(): void { audio(); }
export const musiqueEnCours = () => timer !== null;
export function bruit(nom: Bruit, actif: boolean): void {
  const a = actif ? audio() : null;
  if (!a) return;
  let t = a.currentTime;
  for (const [f, d] of NOTES[nom]) {
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = nom === 'lie' || nom === 'exposed' ? 'square' : 'triangle';
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(VOLUME[nom] ?? 0.4, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(sortie!);
    o.start(t);
    o.stop(t + d + 0.02);
    t += d * 0.9;
  }
}

// ---------- Musique de fond ----------
// Petite boucle douce : accords en arpège sur une gamme pentatonique, tempo qui monte quand ça chauffe.
const ACCORDS = [[220, 261.6, 329.6], [196, 246.9, 293.7], [174.6, 220, 261.6], [196, 246.9, 329.6]];
let timer: ReturnType<typeof setTimeout> | null = null;
let master: GainNode | null = null;
let pas = 0;
const MUSIQUE = 0.45; // sous les sons et la voix
/** La musique se fait discrète pendant que la voix parle. */
function baisserMusique(oui: boolean): void {
  if (master && ctx) master.gain.setTargetAtTime(oui ? MUSIQUE * 0.3 : MUSIQUE, ctx.currentTime, 0.08);
}
let tension = false;

function note(a: AudioContext, f: number, t: number, d: number, vol: number): void {
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = 'triangle';
  o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.04);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(master!);
  o.start(t);
  o.stop(t + d + 0.05);
}

function boucle(): void {
  const a = audio();
  if (!a || !master) return;
  const tempo = tension ? 0.22 : 0.34;
  // Audio pas encore autorisé (aucun geste) : on attend sans empiler de notes.
  if (a.state !== 'running') { timer = setTimeout(boucle, 500); return; }
  const accord = ACCORDS[Math.floor(pas / 8) % ACCORDS.length]!;
  const t = a.currentTime + 0.02;
  const i = pas % 8;
    // Les haut-parleurs de téléphone ne rendent presque pas les graves : la mélodie joue une octave plus haut.
  if (i === 0) { note(a, accord[0]!, t, tempo * 7, 0.11); note(a, accord[0]! * 2, t, tempo * 5, 0.05); }
  if (i === 4) note(a, accord[1]!, t, tempo * 3, 0.07);
  note(a, accord[[0, 1, 2, 1, 2, 1, 0, 2][i]!]! * (i === 5 ? 4 : 2), t, tempo * 1.6, 0.1);
  pas++;
  timer = setTimeout(boucle, tempo * 1000);
}

/** Lance ou arrête la musique ; `chaud` accélère le rythme. */
export function musique(actif: boolean, chaud = false): void {
  tension = chaud;
  if (!actif) {
    if (timer) clearTimeout(timer);
    timer = null;
    if (master && ctx) { master.gain.setTargetAtTime(0, ctx.currentTime, 0.2); }
    return;
  }
  const a = audio();
  if (!a || timer) return;
  master = a.createGain();
  master.gain.value = 0.0001;
  master.connect(sortie!);
  master.gain.setTargetAtTime(MUSIQUE, a.currentTime, 0.5);
  boucle();
}
