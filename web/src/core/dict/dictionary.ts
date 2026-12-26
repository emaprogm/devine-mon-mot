import {
  hasExcludedLigature,
  isLettersOnly,
  isPlayable,
  isValidLength,
  normalize,
} from './normalize.js';
import { t, type MessageKey } from './messages.js';

/** Une entrée : forme accentuée d'origine et forme normalisée. */
export type DictEntry = readonly [accented: string, normalized: string];

/** Format du fichier dict.fr.json, lu aussi par le cœur Rust et l'application Flutter. */
export interface DictFile {
  format: 1;
  source: { name: string; version: string; licence: string; url: string };
  rules: string[];
  count: number;
  byLength: Record<string, DictEntry[]>;
}

export type ValidationCode =
  'invalidLength' | 'empty' | 'notLetters' | 'ligature' | 'wrongLength' | 'unknown';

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

  constructor(readonly file: DictFile) {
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
  validate(input: string, n: number): ValidationResult {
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
    const lower = word.toLowerCase();
    const original = forms.find((f) => f === lower) ?? forms[0] ?? lower;
    return { ok: true, original, normalized: norm };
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
