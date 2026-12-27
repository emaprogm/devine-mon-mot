/**
 * Données de l'appli, rangées en « fiches » prêtes pour la synchronisation :
 * chaque fiche a un identifiant unique, une date de création, une date de modification
 * et une marque « supprimé ». Une suppression ne fait que poser cette marque, sinon
 * l'autre appareil ferait revenir la fiche.
 *
 * Version 0.1 : tout reste sur l'appareil (stockage local). Chaque compte aura son
 * propre tiroir (clé « local » tant qu'aucun compte n'est connecté).
 */
export const FORMAT = 1; // Version du format des fiches.

export type Kind = 'profil' | 'reglages' | 'partie';

export interface Fiche<D = unknown> {
  id: string;
  kind: Kind;
  format: number;
  createdAt: number;
  updatedAt: number;
  deleted: boolean;
  data: D;
}

export type StyleName = 'papier' | 'bois' | 'plat' | 'pate';
export type Theme = 'auto' | 'light' | 'dark';
export type Level = 'easy' | 'medium' | 'hard';

/** Avatar : un emoji, ou une petite photo (data URL JPEG). */
export interface Profil { name: string; avatar?: string }
export type Volume = 'doux' | 'normal' | 'fort';
export type Langue = 'fr' | 'fr-pur' | 'en' | 'es';
export type NiveauMots = 'simples' | 'standards' | 'compliques';
export interface Reglages { style: StyleName; theme: Theme; level: Level; sounds: boolean; vibrations: boolean; n: number; voix: boolean; musique: boolean; coeurs: boolean;
  /** Sons des boutons et des touches. */
  clics: boolean;
  /** Essais limités pour proposer un mot entier (option de partie). */
  essais: boolean;
  /** La voix annonce aussi les mensonges (option de partie, désactivée par défaut). */
  voixMensonges: boolean;
  /** Volume des sons et de la musique (la voix suit le volume du téléphone). */
  volume: Volume;
  /** Options de partie : langue et niveau des mots, temps de réflexion (secondes, 0 = sans limite). */
  langue: Langue; niveauMots: NiveauMots; delai: number }
export interface Partie {
  mode: 'robot' | 'duel';
  opponent: string;
  level: Level | null;
  n: number;
  won: boolean;
  reason: 'found' | 'forfeit' | 'left';
  myMoves: number;
  theirMoves: number;
  durationMs: number;
  myWord: string;
  theirWord: string;
  endedAt: number;
}

export const STYLES: StyleName[] = ['papier', 'bois', 'plat', 'pate'];
export const DEFAULT_REGLAGES: Reglages = { style: 'papier', theme: 'auto', level: 'medium', sounds: true, vibrations: true, n: 6, voix: true, musique: true, coeurs: true, clics: true, essais: true, voixMensonges: false, volume: 'fort', langue: 'fr', niveauMots: 'standards', delai: 0 };

/** Petit stockage clé-valeur, remplaçable dans les tests. */
export interface KV { get(k: string): string | null; set(k: string, v: string): void; remove(k: string): void; keys(): string[] }
export const browserKV: KV = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* stockage plein ou interdit */ } },
  remove: (k) => { try { localStorage.removeItem(k); } catch { /* idem */ } },
  keys: () => { try { return Object.keys(localStorage); } catch { return []; } },
};

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** Vérifie qu'un objet a bien la forme d'une fiche (import, synchronisation). */
export function isFiche(x: unknown): x is Fiche {
  return isObj(x) && typeof x.id === 'string' && x.id.length > 0 && x.id.length <= 100 &&
    (x.kind === 'profil' || x.kind === 'reglages' || x.kind === 'partie') &&
    typeof x.format === 'number' && typeof x.createdAt === 'number' && typeof x.updatedAt === 'number' &&
    typeof x.deleted === 'boolean' && isObj(x.data);
}

/** Met une fiche ancienne au format actuel. Format 1 : rien à faire. */
export function upgrade(f: Fiche): Fiche { return f.format === FORMAT ? f : { ...f, format: FORMAT }; }

/** Fusion de deux ensembles : pour une même fiche, la version modifiée le plus récemment gagne. */
export function merge(a: Fiche[], b: Fiche[]): Fiche[] {
  const out = new Map<string, Fiche>();
  for (const f of [...a, ...b]) {
    const cur = out.get(f.id);
    if (!cur || f.updatedAt > cur.updatedAt) out.set(f.id, f);
  }
  return [...out.values()];
}

export class Store {
  private fiches = new Map<string, Fiche>();
  private listeners = new Set<() => void>();
  constructor(private readonly kv: KV = browserKV, private account = 'local', private now: () => number = Date.now) { this.load(); }

  private get key() { return `dmm.v${FORMAT}.${this.account}.fiches`; }
  get accountId(): string { return this.account; }

  /** Change de tiroir : chaque compte a ses propres fiches sur l'appareil (jamais mélangées). */
  switchAccount(account: string): void {
    if (account === this.account) return;
    this.account = account;
    this.load();
    for (const l of this.listeners) l();
  }

  /** Vrai si ce compte a déjà des fiches sur cet appareil. */
  hasAccountData(account: string): boolean { return this.kv.get(`dmm.v${FORMAT}.${account}.fiches`) !== null; }

  /** Fiches d'un autre tiroir, en lecture (pour la première connexion). */
  peek(account: string): Fiche[] {
    try {
      const list: unknown = JSON.parse(this.kv.get(`dmm.v${FORMAT}.${account}.fiches`) ?? '[]');
      return Array.isArray(list) ? list.filter(isFiche).map(upgrade) : [];
    } catch { return []; }
  }

  /** Petite note par appareil (ex. : données locales déjà ajoutées à un compte). */
  note(key: string, value?: string): string | null {
    const k = `dmm.note.${key}`;
    if (value !== undefined) this.kv.set(k, value);
    return this.kv.get(k);
  }

  /** Ajoute des fiches venues d'ailleurs (compte en ligne, autre tiroir) : la plus récente gagne. */
  applyRemote(list: Fiche[]): number {
    let changedCount = 0;
    for (const raw of list) {
      if (!isFiche(raw)) continue;
      const f = upgrade(raw);
      const cur = this.fiches.get(f.id);
      if (!cur || f.updatedAt > cur.updatedAt) { this.fiches.set(f.id, f); changedCount++; }
    }
    if (changedCount) this.save();
    return changedCount;
  }

  private load(): void {
    this.fiches.clear();
    try {
      const raw = this.kv.get(this.key);
      const list: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(list)) for (const f of list) if (isFiche(f)) this.fiches.set(f.id, upgrade(f));
    } catch { /* fichier abîmé : on repart à vide, la sauvegarde automatique reste disponible */ }
  }

  private save(): void {
    this.kv.set(this.key, JSON.stringify([...this.fiches.values()]));
    for (const l of this.listeners) l();
  }

  onChange(l: () => void): () => void { this.listeners.add(l); return () => this.listeners.delete(l); }

  all(includeDeleted = false): Fiche[] { return [...this.fiches.values()].filter((f) => includeDeleted || !f.deleted); }
  get<D>(id: string): Fiche<D> | undefined { const f = this.fiches.get(id); return f && !f.deleted ? (f as Fiche<D>) : undefined; }

  put<D>(kind: Kind, data: D, id: string = newId()): Fiche<D> {
    const t = this.now();
    const old = this.fiches.get(id);
    const f: Fiche<D> = { id, kind, format: FORMAT, createdAt: old?.createdAt ?? t, updatedAt: Math.max(t, (old?.updatedAt ?? 0) + 1), deleted: false, data };
    this.fiches.set(id, f);
    this.save();
    return f;
  }

  remove(id: string): void {
    const f = this.fiches.get(id);
    if (!f || f.deleted) return;
    this.fiches.set(id, { ...f, deleted: true, updatedAt: Math.max(this.now(), f.updatedAt + 1) });
    this.save();
  }

  // ---- Raccourcis ----
  profil(): Profil { return { name: '', ...(this.get<Profil>('profil')?.data ?? {}) }; }
  setProfil(p: Partial<Profil>): void { this.put('profil', { ...this.profil(), ...p }, 'profil'); }
  reglages(): Reglages { return { ...DEFAULT_REGLAGES, ...(this.get<Reglages>('reglages')?.data ?? {}) }; }
  setReglages(r: Partial<Reglages>): void { this.put('reglages', { ...this.reglages(), ...r }, 'reglages'); }
  parties(): Fiche<Partie>[] {
    return (this.all().filter((f) => f.kind === 'partie') as Fiche<Partie>[]).sort((x, y) => y.data.endedAt - x.data.endedAt);
  }
  addPartie(p: Partie): string { return this.put('partie', p).id; }
  clearParties(): void { for (const f of this.parties()) this.remove(f.id); }

  // ---- Sauvegarde .json ----
  exportJson(): string {
    return JSON.stringify({ app: 'devine-mon-mot', format: FORMAT, exportedAt: new Date(this.now()).toISOString(), fiches: this.all(true) }, null, 2);
  }

  /** Copie de sécurité automatique, gardée sur l'appareil (les 3 dernières). */
  backup(reason: string): void {
    const k = `dmm.sauvegarde.${this.account}.${this.now()}`;
    this.kv.set(k, JSON.stringify({ reason, fiches: this.all(true) }));
    const old = this.kv.keys().filter((x) => x.startsWith(`dmm.sauvegarde.${this.account}.`)).sort();
    for (const x of old.slice(0, Math.max(0, old.length - 3))) this.kv.remove(x);
  }

  /** Importe une sauvegarde : fusion avec les fiches présentes, après une copie de sécurité. */
  importJson(text: string): { added: number; updated: number } {
    let parsed: unknown;
    try { parsed = JSON.parse(text); } catch { throw new Error('Ce fichier n’est pas une sauvegarde lisible.'); }
    if (!isObj(parsed) || parsed.app !== 'devine-mon-mot' || !Array.isArray(parsed.fiches)) throw new Error('Ce fichier n’est pas une sauvegarde de Devine mon mot.');
    if (typeof parsed.format === 'number' && parsed.format > FORMAT) throw new Error('Cette sauvegarde vient d’une version plus récente de l’appli. Mets l’appli à jour d’abord.');
    const incoming = parsed.fiches.filter(isFiche).map(upgrade);
    this.backup('import');
    let added = 0, updated = 0;
    for (const f of incoming) {
      const cur = this.fiches.get(f.id);
      if (!cur) { added++; this.fiches.set(f.id, f); } else if (f.updatedAt > cur.updatedAt) { updated++; this.fiches.set(f.id, f); }
    }
    this.save();
    return { added, updated };
  }
}

/** Chiffres du profil, calculés à partir des fiches de parties (jamais un total écrasé). */
export function stats(parties: Fiche<Partie>[]) {
  const played = parties.length;
  const wins = parties.filter((p) => p.data.won).length;
  let streak = 0;
  for (const p of parties) { if (p.data.won) streak++; else break; }
  const winMoves = parties.filter((p) => p.data.won && p.data.reason === 'found').map((p) => p.data.myMoves);
  const best = winMoves.length ? Math.min(...winMoves) : null;
  return { played, wins, streak, best };
}
