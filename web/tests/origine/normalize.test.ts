import { describe, expect, it } from 'vitest';
import {
  hasExcludedLigature,
  isLettersOnly,
  isPlayable,
  isValidLength,
  normalize,
} from '@devine-mon-mot/dict';

describe('normalize', () => {
  it('retire les accents et met en majuscules', () => {
    expect(normalize('élève')).toBe('ELEVE');
    expect(normalize('Noël')).toBe('NOEL');
    expect(normalize('forêt')).toBe('FORET');
    expect(normalize('où')).toBe('OU');
  });

  it('traite É, È et Ê comme E', () => {
    expect(['É', 'È', 'Ê', 'Ë', 'e'].map(normalize)).toEqual(['E', 'E', 'E', 'E', 'E']);
  });

  it('transforme ç en C', () => {
    expect(normalize('garçon')).toBe('GARCON');
  });

  it('donne le même résultat pour les formes composée et décomposée', () => {
    expect(normalize('été')).toBe(normalize('été'));
  });
});

describe('règles de caractères', () => {
  it('reconnaît les mots faits uniquement de lettres', () => {
    expect(isLettersOnly('maison')).toBe(true);
    expect(isLettersOnly('élève')).toBe(true);
    expect(isLettersOnly('porte-monnaie')).toBe(false);
    expect(isLettersOnly('mai son')).toBe(false);
    expect(isLettersOnly('m4ison')).toBe(false);
    expect(isLettersOnly("aujourd'hui")).toBe(false);
  });

  it('exclut œ et æ', () => {
    expect(hasExcludedLigature('cœur')).toBe(true);
    expect(hasExcludedLigature('ŒUVRE')).toBe(true);
    expect(hasExcludedLigature('ex æquo')).toBe(true);
    expect(isPlayable('cœur')).toBe(false);
    expect(isPlayable('coeur')).toBe(true);
  });

  it('refuse les lettres hors de l’alphabet du jeu', () => {
    expect(isPlayable('straße')).toBe(false);
    expect(isPlayable('ñandou')).toBe(true);
  });

  it('accepte les longueurs de 4 à 10', () => {
    expect([3, 4, 6, 10, 11, 6.5].map(isValidLength)).toEqual([
      false,
      true,
      true,
      true,
      false,
      false,
    ]);
  });
});
