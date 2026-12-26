import { describe, expect, it } from 'vitest';
import { loadDictionary } from '@devine-mon-mot/dict/load';
import { MAX_LENGTH, MIN_LENGTH, normalize } from '@devine-mon-mot/dict';

const dict = loadDictionary();

describe('fichier dict.fr.json', () => {
  it('contient des mots pour chaque longueur de 4 à 10', () => {
    for (let n = MIN_LENGTH; n <= MAX_LENGTH; n++) expect(dict.size(n)).toBeGreaterThan(500);
    expect(dict.file.byLength['3']).toBeUndefined();
    expect(dict.file.byLength['11']).toBeUndefined();
  });

  it('respecte les règles de génération pour chaque entrée', () => {
    for (const [len, entries] of Object.entries(dict.file.byLength)) {
      for (const [accented, norm] of entries) {
        expect(accented).toMatch(/^\p{Ll}+$/u);
        expect(accented).not.toMatch(/[œæ]/);
        expect(norm).toBe(normalize(accented));
        expect(norm).toMatch(/^[A-Z]+$/);
        expect(norm.length).toBe(Number(len));
      }
    }
  });

  it('cite sa source et sa licence', () => {
    expect(dict.file.source.licence).toBe('MPL-2.0');
    expect(dict.file.count).toBe(
      Object.values(dict.file.byLength).reduce((sum, list) => sum + list.length, 0),
    );
  });
});

describe('validation du mot secret', () => {
  it('accepte « maison » en 6 lettres', () => {
    expect(dict.validate('maison', 6)).toEqual({
      ok: true,
      original: 'maison',
      normalized: 'MAISON',
    });
  });

  it('refuse « maizon » (faute d’orthographe)', () => {
    expect(dict.validate('maizon', 6)).toMatchObject({ ok: false, code: 'unknown' });
  });

  it('refuse « azertyu » : mauvaise longueur en 6, inconnu en 7', () => {
    expect(dict.validate('azertyu', 6)).toMatchObject({
      ok: false,
      code: 'wrongLength',
      message: 'Ton mot doit avoir 6 lettres (tu en as écrit 7).',
    });
    expect(dict.validate('azertyu', 7)).toMatchObject({
      ok: false,
      code: 'unknown',
      message: "Ce mot n'existe pas. Vérifie l'orthographe.",
    });
  });

  it('ignore la casse et les espaces autour', () => {
    expect(dict.validate('  MAISON ', 6)).toMatchObject({ ok: true, original: 'maison' });
  });

  it('accepte un mot écrit sans accents et garde l’orthographe d’origine', () => {
    expect(dict.validate('eleve', 5)).toMatchObject({
      ok: true,
      original: 'élève',
      normalized: 'ELEVE',
    });
    expect(dict.validate('élève', 5)).toMatchObject({ ok: true, original: 'élève' });
  });

  it('refuse chiffres, espaces et symboles avec un message précis', () => {
    for (const word of ['mais0n', 'mai son', 'mais-n', 'maiso!', "l'eau", 'straße']) {
      expect(dict.validate(word, 6)).toMatchObject({ ok: false, code: 'notLetters' });
    }
  });

  it('refuse les mots avec œ ou æ', () => {
    expect(dict.validate('cœur', 4)).toMatchObject({ ok: false, code: 'ligature' });
  });

  it('refuse un mot vide et une longueur hors limites', () => {
    expect(dict.validate('   ', 6)).toMatchObject({ ok: false, code: 'empty' });
    expect(dict.validate('maison', 3)).toMatchObject({ ok: false, code: 'invalidLength' });
    expect(dict.validate('maison', 11)).toMatchObject({ ok: false, code: 'invalidLength' });
  });

  it('refuse les noms propres', () => {
    expect(dict.has('paris')).toBe(false);
  });

  it('connaît « ballon »', () => {
    expect(dict.has('ballon')).toBe(true);
  });
});

describe('propositions de mots', () => {
  it('tire 5 mots différents de la bonne longueur', () => {
    for (let n = MIN_LENGTH; n <= MAX_LENGTH; n++) {
      const words = dict.randomWords(n, 5);
      expect(words).toHaveLength(5);
      expect(new Set(words.map(([a]) => a)).size).toBe(5);
      for (const [, norm] of words) expect(norm).toHaveLength(n);
    }
  });

  it('est reproductible avec un générateur fourni', () => {
    let seed = 42;
    const rng = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const first = dict.randomWords(6, 5, rng);
    seed = 42;
    expect(dict.randomWords(6, 5, rng)).toEqual(first);
  });
});
