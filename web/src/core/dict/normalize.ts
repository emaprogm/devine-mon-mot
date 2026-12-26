/** Longueurs de mot autorisées dans le jeu. */
export const MIN_LENGTH = 4;
export const MAX_LENGTH = 10;
export const DEFAULT_LENGTH = 6;

/** Lettres exclues du jeu : « œ » et « æ » n'ont pas de touche dans le tableau A à Z. */
const EXCLUDED_LIGATURES = /[œæ]/iu;
const COMBINING_MARKS = /\p{M}/gu;
const LETTERS_ONLY = /^\p{L}+$/u;
const PLAIN_LETTER = /^[A-Z]$/;

/**
 * Forme normalisée d'un mot ou d'une lettre : décomposition NFD,
 * suppression des signes diacritiques, majuscules. « Élève » devient « ELEVE ».
 */
export function normalize(text: string): string {
  return text.normalize('NFD').replace(COMBINING_MARKS, '').toUpperCase();
}

/** Vrai si le texte ne contient que des lettres (accents compris). */
export function isLettersOnly(text: string): boolean {
  return LETTERS_ONLY.test(text);
}

/** Vrai si le texte contient « œ » ou « æ ». */
export function hasExcludedLigature(text: string): boolean {
  return EXCLUDED_LIGATURES.test(text);
}

/**
 * Vrai si chaque lettre correspond à exactement une touche A à Z du jeu.
 * Exclut « œ », « æ » et les lettres comme « ß » dont la majuscule change la longueur.
 */
export function isPlayable(text: string): boolean {
  if (text.length === 0 || hasExcludedLigature(text)) return false;
  return [...text.normalize('NFC')].every((char) => PLAIN_LETTER.test(normalize(char)));
}

/** Vrai si n est une longueur de mot autorisée (entier de 4 à 10). */
export function isValidLength(n: number): boolean {
  return Number.isInteger(n) && n >= MIN_LENGTH && n <= MAX_LENGTH;
}
