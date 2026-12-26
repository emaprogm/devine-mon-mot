// Version 1.2 : temps de réflexion, langues et niveaux des mots, question toujours posée en duel.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Dictionary, type DictFile } from '@devine-mon-mot/dict';
import { Game, parseClientMessage, parseHostMessage, serialize, type HostMessage, type Outgoing } from '@devine-mon-mot/shared';
import { initialView, reduce } from '../src/state.js';
import { isPasse, PASSE, replay, verify, type Coup, type GameDoc } from '../src/duel/logic.js';

const load = (l: string) => new Dictionary(JSON.parse(readFileSync(new URL(`../public/dict.${l}.json`, import.meta.url), 'utf8')) as DictFile);
const fr = load('fr'), en = load('en'), es = load('es');
const A = 'joueur-A1', B = 'joueur-B1';
const to = (out: Outgoing[], id: string): HostMessage[] => out.filter((o) => o.to === id).map((o) => o.msg);

describe('dictionnaires', () => {
  it('trois langues, mêmes règles de 4 à 10 lettres', () => {
    for (const d of [fr, en, es]) for (let n = 4; n <= 10; n++) expect(d.size(n)).toBeGreaterThan(1000);
    expect(fr.langue).toBe('fr'); expect(en.langue).toBe('en'); expect(es.langue).toBe('es');
    expect(en.has('house')).toBe(true); expect(es.has('casa')).toBe(true); expect(es.has('niño')).toBe(true);
    expect(fr.has('maison')).toBe(true);
  });

  it('« 100 % français » refuse les mots venus de l’anglais, pas les autres', () => {
    expect(fr.isAnglicism('SNACK')).toBe(true);
    expect(fr.isAnglicism('PARKING')).toBe(true);
    expect(fr.isAnglicism('MAISON')).toBe(false);
    expect(fr.validate('snack', 5).ok).toBe(true);
    expect(fr.validate('snack', 5, { pur: true })).toMatchObject({ ok: false, code: 'anglicism' });
    expect(fr.validate('maison', 6, { pur: true }).ok).toBe(true);
    for (let i = 0; i < 20; i++) for (const [, n] of fr.pick(7, 6, { niveau: 'simples', pur: true })) expect(fr.isAnglicism(n)).toBe(false);
  });

  it('les mots simples sont plus courants que les mots compliqués', () => {
    const moy = (l: readonly (readonly [string, string, number?])[]) => l.reduce((a, e) => a + (e[2] ?? 0), 0) / l.length;
    for (const d of [fr, en, es]) for (const n of [4, 6, 8, 10]) {
      const simples = d.pick(n, 200, { niveau: 'simples' });
      const durs = d.pick(n, 200, { niveau: 'compliques' });
      expect(simples.length).toBeGreaterThan(20);
      expect(moy(simples)).toBeGreaterThan(moy(durs) + 10);
    }
  });

  it('un mot espagnol avec ñ se joue avec la touche N', () => {
    expect(es.validate('niño', 4)).toMatchObject({ ok: true, normalized: 'NINO' });
  });
});

describe('temps de réflexion', () => {
  it('passer son tour : message « timeout » aux deux, puis le tour change', () => {
    const game = new Game({ code: 'KZPD', n: 6, dictionary: fr, random: () => 0.1 });
    game.addPlayer(A, 'Léa'); game.addPlayer(B, 'Hugo');
    game.setWord(A, 'ballon'); game.setWord(B, 'maison');
    const out = game.pass(A, 1);
    expect(to(out, A)).toEqual([{ v: 1, t: 'timeout', by: 'you', seq: 1 }, { v: 1, t: 'turn', yourTurn: false }]);
    expect(to(out, B)[0]).toEqual({ v: 1, t: 'timeout', by: 'opponent', seq: 1 });
    expect(game.pass(A, 2)[0]?.msg).toMatchObject({ t: 'error', code: 'notYourTurn' });
    for (const o of out) expect(parseHostMessage(serialize(o.msg)).ok).toBe(true);
    expect(parseClientMessage(JSON.stringify({ v: 1, t: 'pass', seq: 3 })).ok).toBe(true);
    let v = reduce(initialView('robot', 6), { v: 1, t: 'start', yourTurn: true });
    v = reduce(v, to(out, A)[0]!);
    expect(v.nextSeq).toBe(2);
    expect(v.announce).toMatch(/Temps écoulé/);
  });

  it('en duel, le coup « temps écoulé » devient un message timeout et ne compte pas comme une triche', () => {
    expect(isPasse({ kind: 'word', value: PASSE })).toBe(true);
    const g = duelDoc();
    const coups: Coup[] = [{ round: 0, idx: 1, by: 'host', kind: 'word', value: PASSE, result: { correct: false }, at: 1 }];
    const r = replay(g, coups, 'guest', { round: 0, original: 'maison', normalized: 'MAISON', salt: 'x' });
    expect(r.messages.map((m) => m.msg)).toContainEqual({ v: 1, t: 'timeout', by: 'opponent', seq: 1 });
    expect(r.myTurn).toBe(true);
    expect(verify('MAISON', coups, 'host', 0, 0)).toBe(true);
  });
});

function duelDoc(coeurs = false): GameDoc {
  const p = (uid: string, name: string) => ({ uid, name, commit: { round: 0, hash: 'h' }, reveal: null, rematch: null, lastSeen: 1 });
  return { v: 1, code: 'ABCD', n: 6, round: 0, status: 'playing', host: p('h1', 'Léa'), guest: p('g1', 'Hugo'), members: ['h1', 'g1'], turn: 'host', premier: 'host',
    startedAt: 1, endedAt: null, winner: null, reason: null, createdAt: 1, updatedAt: 1, ...(coeurs && { coeurs: true }), options: { langue: 'fr', niveau: 'simples', delai: 60 } };
}

describe('duel : la question est toujours posée, même sans cœur', () => {
  it('après deux mensonges (6 lettres, 2 cœurs), la troisième demande reste une question', () => {
    const g = duelDoc(true);
    const secret = { round: 0, original: 'maison', normalized: 'MAISON', salt: 'x' };
    const coups: Coup[] = [
      { round: 0, idx: 1, by: 'host', kind: 'letter', value: 'M', result: { positions: [] }, at: 1 },
      { round: 0, idx: 2, by: 'guest', kind: 'letter', value: 'B', result: { positions: [1] }, at: 2 },
      { round: 0, idx: 3, by: 'host', kind: 'letter', value: 'A', result: { positions: [] }, at: 3 },
      { round: 0, idx: 4, by: 'guest', kind: 'letter', value: 'L', result: { positions: [3, 4] }, at: 4 },
      { round: 0, idx: 5, by: 'host', kind: 'letter', value: 'M', result: null, at: 5 },
    ];
    const r = replay(g, coups, 'guest', secret);
    expect(r.ask?.idx).toBe(5);
    expect(r.actions).toEqual([]);
    expect(r.messages.map((m) => m.msg)).toContainEqual({ v: 1, t: 'letterAsked', letter: 'M', coeurs: 0 });
  });
});
