import { readFileSync } from 'node:fs';
import { Dictionary, type DictFile } from '../src/core/dict/dictionary.js';

/** Chemin par défaut du fichier, surchargeable par la variable DICT_PATH. */
export const DEFAULT_DICT_URL = new URL('../public/dict.fr.json', import.meta.url);

/** Charge le dictionnaire depuis le disque (Node.js uniquement). */
export function loadDictionary(path: string | URL = process.env.DICT_PATH ?? DEFAULT_DICT_URL) {
  return new Dictionary(JSON.parse(readFileSync(path, 'utf8')) as DictFile);
}
