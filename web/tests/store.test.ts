import { describe, expect, it } from 'vitest';
import { FORMAT, Store, merge, stats, type KV, type Partie } from '../src/data/store.js';

function memKV(): KV & { m: Map<string, string> } {
  const m = new Map<string, string>();
  return { m, get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v), remove: (k) => void m.delete(k), keys: () => [...m.keys()] };
}
const partie = (won: boolean, moves: number, endedAt: number): Partie => ({
  mode: 'robot', opponent: 'Robot', level: 'medium', n: 6, won, reason: 'found', myMoves: moves, theirMoves: 9, durationMs: 1000, myWord: 'ballon', theirWord: 'maison', endedAt,
});

describe('fiches', () => {
  it('chaque fiche porte identifiant, dates, marque supprimé et version du format', () => {
    let t = 1000;
    const s = new Store(memKV(), 'local', () => t);
    const f = s.put('profil', { name: 'Léa' }, 'profil');
    expect(f).toMatchObject({ id: 'profil', kind: 'profil', format: FORMAT, createdAt: 1000, updatedAt: 1000, deleted: false });
    t = 2000;
    s.setProfil({ name: 'Zoé' });
    expect(s.get('profil')).toMatchObject({ createdAt: 1000, updatedAt: 2000 });
  });

  it('une suppression pose la marque au lieu d’effacer', () => {
    const kv = memKV();
    const s = new Store(kv, 'local', () => 5);
    s.addPartie(partie(true, 7, 1));
    const id = s.parties()[0].id;
    s.clearParties();
    expect(s.parties()).toHaveLength(0);
    const raw = s.all(true).find((f) => f.id === id)!;
    expect(raw.deleted).toBe(true);
    expect(raw.updatedAt).toBeGreaterThan(5);
  });

  it('les données survivent à un redémarrage et deux comptes ne se mélangent pas', () => {
    const kv = memKV();
    new Store(kv, 'local').setProfil({ name: 'Léa' });
    expect(new Store(kv, 'local').profil().name).toBe('Léa');
    expect(new Store(kv, 'compteB').profil().name).toBe('');
  });

  it('statistiques calculées à partir des parties', () => {
    const s = new Store(memKV());
    s.addPartie(partie(false, 12, 1));
    s.addPartie(partie(true, 9, 2));
    s.addPartie(partie(true, 7, 3));
    expect(stats(s.parties())).toEqual({ played: 3, wins: 2, streak: 2, best: 7 });
    expect(stats([])).toEqual({ played: 0, wins: 0, streak: 0, best: null });
  });
});

describe('sauvegarde .json', () => {
  it('exporter puis importer sur un autre appareil redonne les mêmes données', () => {
    const a = new Store(memKV());
    a.setProfil({ name: 'Léa' });
    a.setReglages({ style: 'bois', theme: 'dark' });
    a.addPartie(partie(true, 8, 10));
    const json = a.exportJson();
    const b = new Store(memKV());
    const res = b.importJson(json);
    expect(res.added).toBe(3);
    expect(b.profil().name).toBe('Léa');
    expect(b.reglages()).toMatchObject({ style: 'bois', theme: 'dark' });
    expect(b.parties()).toHaveLength(1);
    // Importer deux fois ne crée pas de doublon.
    expect(b.importJson(json)).toEqual({ added: 0, updated: 0 });
  });

  it('à l’import, la version la plus récente de chaque fiche gagne', () => {
    let t = 100;
    const a = new Store(memKV(), 'local', () => t);
    a.setProfil({ name: 'Ancien' });
    const old = a.exportJson();
    t = 200;
    a.setProfil({ name: 'Récent' });
    a.importJson(old);
    expect(a.profil().name).toBe('Récent');
  });

  it('fait une copie de sécurité avant l’import et en garde 3', () => {
    let t = 1;
    const kv = memKV();
    const s = new Store(kv, 'local', () => t++);
    const json = s.exportJson();
    for (let i = 0; i < 5; i++) s.importJson(json);
    expect(kv.keys().filter((k) => k.startsWith('dmm.sauvegarde.local.'))).toHaveLength(3);
  });

  it('refuse un fichier abîmé ou étranger sans rien changer', () => {
    const s = new Store(memKV());
    s.setProfil({ name: 'Léa' });
    expect(() => s.importJson('pas du json')).toThrow(/lisible/);
    expect(() => s.importJson('{"app":"autre","fiches":[]}')).toThrow(/Devine mon mot/);
    expect(() => s.importJson(JSON.stringify({ app: 'devine-mon-mot', format: 99, fiches: [] }))).toThrow(/plus récente/);
    // Les fiches mal formées sont ignorées.
    expect(s.importJson(JSON.stringify({ app: 'devine-mon-mot', format: 1, fiches: [{ id: 'x' }, null, 3] }))).toEqual({ added: 0, updated: 0 });
    expect(s.profil().name).toBe('Léa');
  });

  it('fusion : la plus récente gagne, les suppressions aussi', () => {
    const base = { kind: 'partie' as const, format: 1, createdAt: 1, data: {} };
    const r = merge([{ ...base, id: 'a', updatedAt: 5, deleted: false }], [{ ...base, id: 'a', updatedAt: 6, deleted: true }, { ...base, id: 'b', updatedAt: 1, deleted: false }]);
    expect(r.find((f) => f.id === 'a')!.deleted).toBe(true);
    expect(r).toHaveLength(2);
  });
});
