import {
  hasExcludedLigature,
  isLettersOnly,
  isPlayable,
  isValidLength,
  normalize,
} from './normalize.js';
import { t, type MessageKey } from './messages.js';

/** Une entrée : forme accentuée d'origine et forme normalisée. */
export type DictEntry = readonly [accented: string, normalized: string, zipf10?: number];

/** Niveau des mots proposés (et du mot du robot), d'après leur fréquence d'usage. */
export type Niveau = 'simples' | 'standards' | 'compliques';
/** Fréquence (Zipf × 10) de chaque niveau : [minimum, maximum exclu]. */
export const NIVEAUX: Record<Niveau, [number, number]> = { simples: [38, 99], standards: [26, 42], compliques: [1, 28] };
export interface PickOptions { niveau?: Niveau; pur?: boolean }

/** Format du fichier dict.fr.json, lu aussi par le cœur Rust et l'application Flutter. */
export interface DictFile {
  format: 1;
  source: { name: string; version: string; licence: string; url: string };
  rules: string[];
  count: number;
  /** Langue des mots (fr si absente). */
  langue?: string;
  /** Formes normalisées des mots d'origine anglaise (option « 100 % français »). */
  anglicismes?: string[];
  byLength: Record<string, DictEntry[]>;
}

export type ValidationCode =
  'invalidLength' | 'empty' | 'notLetters' | 'ligature' | 'wrongLength' | 'unknown' | 'anglicism';

export type ValidationResult =
  | { ok: true; original: string; normalized: string }
  | { ok: false; code: ValidationCode; message: string };

function fail(
  code: ValidationCode,
  params: Record<string, string | number> = {},
): ValidationResult {
  return { ok: false, code, message: t(`dict.${code}` as MessageKey, params) };
}

export class Dictionary {
  /** Par longueur : forme normalisée vers formes accentuées connues. */
  private readonly index = new Map<number, Map<string, string[]>>();
  /** Par longueur : liste des entrées, pour le tirage au sort. */
  private readonly lists = new Map<number, DictEntry[]>();

  private readonly angl: Set<string>;
  readonly langue: string;

  constructor(readonly file: DictFile) {
    this.angl = new Set(file.anglicismes ?? []);
    this.langue = file.langue ?? 'fr';
    for (const [len, entries] of Object.entries(file.byLength)) {
      const n = Number(len);
      const byNorm = new Map<string, string[]>();
      for (const [accented, norm] of entries) {
        const forms = byNorm.get(norm);
        if (forms) forms.push(accented);
        else byNorm.set(norm, [accented]);
      }
      this.index.set(n, byNorm);
      this.lists.set(n, entries);
    }
  }

  /** Nombre de mots de longueur n. */
  size(n: number): number {
    return this.lists.get(n)?.length ?? 0;
  }

  /** Vrai si le mot (accents facultatifs) existe dans le dictionnaire. */
  has(word: string): boolean {
    const norm = normalize(word.trim());
    return this.index.get(norm.length)?.has(norm) ?? false;
  }

  /** Formes normalisées des mots de longueur n (pour le robot). */
  normalizedWords(n: number): string[] {
    return [...(this.index.get(n)?.keys() ?? [])];
  }

  /**
   * Valide un mot secret écrit par un joueur pour une partie à n lettres.
   * Les accents sont facultatifs : « eleve » est accepté et l'orthographe
   * du dictionnaire (« élève ») est gardée pour l'affichage de fin.
   */
  /** Vrai si la forme normalisée est un mot d'origine anglaise (dictionnaire français). */
  isAnglicism(normalized: string): boolean {
    return this.angl.has(normalized);
  }

  validate(input: string, n: number, opts: PickOptions = {}): ValidationResult {
    if (!isValidLength(n)) return fail('invalidLength', { min: 4, max: 10 });
    const word = input.trim();
    if (word.length === 0) return fail('empty');
    if (hasExcludedLigature(word)) return fail('ligature');
    if (!isLettersOnly(word)) return fail('notLetters');
    if (!isPlayable(word)) return fail('notLetters');
    const norm = normalize(word);
    if (norm.length !== n) return fail('wrongLength', { n, count: norm.length });
    const forms = this.index.get(n)?.get(norm);
    if (!forms) return fail('unknown');
    if (opts.pur && this.angl.has(norm)) return fail('anglicism');
    const lower = word.toLowerCase();
    const original = forms.find((f) => f === lower) ?? forms[0] ?? lower;
    return { ok: true, original, normalized: norm };
  }

  /**
   * Tire au hasard `count` mots de longueur n du niveau demandé (fréquence d'usage),
   * sans anglicismes avec `pur`. Si le niveau a trop peu de mots, il s'élargit.
   */
  pick(n: number, count: number, opts: PickOptions = {}, random: () => number = Math.random): DictEntry[] {
    const all = (this.lists.get(n) ?? []).filter((e) => !opts.pur || !this.angl.has(e[1]));
    if (!opts.niveau || all.every((e) => e[2] === undefined)) return sample(all, count, random);
    let [lo, hi] = NIVEAUX[opts.niveau];
    let pool = all.filter((e) => (e[2] ?? 0) >= lo && (e[2] ?? 0) < hi);
    while (pool.length < Math.max(30, count) && (lo > 0 || hi < 99)) {
      lo = Math.max(0, lo - 4); hi = Math.min(99, hi + 4);
      pool = all.filter((e) => (e[2] ?? 0) >= lo && (e[2] ?? 0) < hi);
    }
    return sample(pool, count, random);
  }

  /** Tire au hasard `count` mots différents de longueur n. */
  randomWords(n: number, count: number, random: () => number = Math.random): DictEntry[] {
    const list = this.lists.get(n) ?? [];
    const picked = new Set<number>();
    const target = Math.min(count, list.length);
    while (picked.size < target) picked.add(Math.floor(random() * list.length));
    return [...picked].map((i) => list[i] as DictEntry);
  }
}

function sample(list: readonly DictEntry[], count: number, random: () => number): DictEntry[] {
  const picked = new Set<number>();
  const target = Math.min(count, list.length);
  while (picked.size < target) picked.add(Math.floor(random() * list.length));
  return [...picked].map((i) => list[i] as DictEntry);
}
