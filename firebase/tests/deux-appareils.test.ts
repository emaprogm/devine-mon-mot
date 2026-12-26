// Deux appareils simulés, reliés aux émulateurs Firebase (compte + base de données).
import fs from 'node:fs';
import { loadDictionary } from '@devine-mon-mot/dict/load';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Store, type KV } from '../../web/src/data/store.js';
import { Cloud } from '../../web/src/sync/cloud.js';
import { createDuel, DuelSession, joinDuel, readDuel } from '../../web/src/duel/session.js';
import { Dictionary, type DictFile } from '../../web/src/core/dict/index.js';
import { initialView, reduce, type GameView } from '../../web/src/state.js';

const config = { apiKey: 'demo-key', authDomain: 'demo-devine-mon-mot.firebaseapp.com', projectId: 'demo-devine-mon-mot', appId: 'demo' };
const emulator = { auth: 'http://127.0.0.1:9099', firestoreHost: '127.0.0.1', firestorePort: 8080 };
const memKV = (): KV & { m: Map<string, string> } => { const m = new Map<string, string>(); return { m, get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v), remove: (k) => void m.delete(k), keys: () => [...m.keys()] }; };
const device = (platform: string) => { const kv = memKV(); const store = new Store(kv); return { kv, store, cloud: new Cloud(store, { config, emulator, platform, version: '1.0.0', memoryCache: true }) }; };
const until = async (cond: () => boolean, label: string, ms = 20000) => {
  const t0 = Date.now();
  while (!cond()) { if (Date.now() - t0 > ms) throw new Error('délai dépassé : ' + label); await new Promise((r) => setTimeout(r, 50)); }
};
const stamp = Date.now().toString(36);

beforeAll(async () => {
  // Règles réelles chargées dans l'émulateur.
  const env = await initializeTestEnvironment({ projectId: 'demo-devine-mon-mot', firestore: { rules: fs.readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 } });
  await env.clearFirestore();
});

describe('synchronisation entre deux appareils du même compte', () => {
  it('une partie jouée sur le PC arrive sur le téléphone ; la première connexion garde les données locales', async () => {
    const pc = device('windows');
    pc.store.setProfil({ name: 'Léa' });
    pc.store.addPartie({ mode: 'robot', opponent: 'Robot', level: 'easy', n: 6, won: true, reason: 'found', myMoves: 7, theirMoves: 8, durationMs: 1, myWord: 'ballon', theirWord: 'maison', endedAt: 1 });
    await pc.cloud.whenReady();
    await pc.cloud.signUp(`lea-${stamp}@test.fr`, 'motdepasse');
    await until(() => pc.cloud.state === 'synchronise', 'pc synchronisé');
    expect(pc.store.accountId).toBe(pc.cloud.user!.uid);
    expect(pc.store.parties()).toHaveLength(1);
    expect(pc.kv.keys().some((k) => k.startsWith('dmm.sauvegarde.'))).toBe(true);
    // Les données sans compte restent sur l'appareil.
    expect(pc.store.peek('local').length).toBeGreaterThan(0);

    const tel = device('android');
    await tel.cloud.whenReady();
    await tel.cloud.signIn(`lea-${stamp}@test.fr`, 'motdepasse');
    await until(() => tel.store.parties().length === 1 && tel.store.profil().name === 'Léa', 'téléphone reçoit les fiches');

    tel.store.setReglages({ style: 'bois' });
    await until(() => pc.store.reglages().style === 'bois', 'pc reçoit le réglage');
    tel.store.clearParties();
    await until(() => pc.store.parties().length === 0, 'suppression marquée transmise');

    // Déconnexion : on revient au tiroir sans compte, rien n'est effacé.
    await tel.cloud.signOut();
    await until(() => tel.store.accountId === 'local', 'retour au tiroir local');
    expect(tel.store.peek(pc.cloud.user!.uid).length).toBeGreaterThan(0);
    pc.cloud.stop(); tel.cloud.stop();
  });

  it('deux comptes sur le même appareil ne se mélangent pas', async () => {
    const d = device('android');
    await d.cloud.whenReady();
    await d.cloud.signUp(`a-${stamp}@test.fr`, 'motdepasse');
    await until(() => d.cloud.state === 'synchronise', 'a synchronisé');
    d.store.setProfil({ name: 'Alice' });
    await d.cloud.signOut();
    await until(() => d.store.accountId === 'local', 'déconnecté');
    await d.cloud.signUp(`b-${stamp}@test.fr`, 'motdepasse');
    await until(() => d.cloud.state === 'synchronise', 'b synchronisé');
    expect(d.store.profil().name).not.toBe('Alice');
    d.cloud.stop();
  });
});

describe('duel entre deux appareils', () => {
  it('partie complète, réponses vérifiées, fin identique des deux côtés, puis revanche', async () => {
    const dictionary = loadDictionary();
    const a = device('windows'); const b = device('android');
    await a.cloud.whenReady(); await b.cloud.whenReady();
    await a.cloud.signUp(`hote-${stamp}@test.fr`, 'motdepasse');
    await b.cloud.signUp(`invite-${stamp}@test.fr`, 'motdepasse');
    await until(() => !!a.cloud.user && !!b.cloud.user, 'deux comptes');

    let va: GameView = initialView('duel', 6); let vb: GameView = initialView('duel', 6);
    const cheats: string[] = [];
    const code = await createDuel(a.cloud.db, a.cloud.user!.uid, 'Léa', 6);
    expect(code).toMatch(/^[A-Z]{4}$/);
    const sa = new DuelSession(a.cloud.db, code, a.cloud.user!.uid, dictionary, (m) => { va = reduce(va, m); }, a.kv, { onCheat: (n) => cheats.push(n) });
    await until(() => va.phase === 'waiting', 'hôte en attente');
    expect(await joinDuel(b.cloud.db, 'ZZZZ', b.cloud.user!.uid, 'Tom')).toBe('introuvable');
    expect(await joinDuel(b.cloud.db, code, b.cloud.user!.uid, 'Tom')).toBe(true);
    const sb = new DuelSession(b.cloud.db, code, b.cloud.user!.uid, dictionary, (m) => { vb = reduce(vb, m); }, b.kv, { onCheat: (n) => cheats.push(n) });
    await until(() => va.phase === 'choosing' && vb.phase === 'choosing', 'les deux choisissent');
    expect(va.opponent).toBe('Tom'); expect(vb.opponent).toBe('Léa');

    sa.send({ v: 1, t: 'setWord', word: 'xxxxxx' });
    await until(() => !!va.wordError, 'mot refusé');
    sa.send({ v: 1, t: 'setWord', word: 'ballon' });
    sb.send({ v: 1, t: 'setWord', word: 'maison' });
    await until(() => va.phase === 'playing' && vb.phase === 'playing', 'partie commencée');
    expect(va.yourTurn).not.toBe(vb.yourTurn);

    // On joue jusqu'à la fin : chacun propose des lettres à son tour.
    const letters = 'AEIOUSNLBMTR'.split('');
    const used = { a: new Set<string>(), b: new Set<string>() };
    for (let i = 0; i < 40 && (va.phase !== 'finished' || vb.phase !== 'finished'); i++) {
      for (const [s, v, u] of [[sa, () => va, used.a], [sb, () => vb, used.b]] as const) {
        if (v().phase === 'playing' && v().yourTurn) {
          const L = letters.find((x) => !u.has(x))!;
          u.add(L);
          const moves = v().me.moves;
          s.send({ v: 1, t: 'guessLetter', letter: L, seq: 0 });
          await until(() => v().me.moves > moves || v().phase === 'finished', 'coup résolu');
        }
      }
      await new Promise((r) => setTimeout(r, 30));
    }
    await until(() => !!va.end && !!vb.end, 'fin des deux côtés');
    expect(va.end!.winner).not.toBe(vb.end!.winner);
    expect(va.end!.opponentWord).toBe('maison');
    expect(vb.end!.opponentWord).toBe('ballon');
    expect(va.end!.yourMoves).toBe(vb.end!.opponentMoves);
    await new Promise((r) => setTimeout(r, 500));
    expect(cheats).toEqual([]);

    // Revanche.
    sa.send({ v: 1, t: 'rematch' });
    await until(() => vb.rematchAsked, 'demande de revanche reçue');
    sb.send({ v: 1, t: 'rematch' });
    await until(() => va.phase === 'choosing' && vb.phase === 'choosing' && !va.myWord, 'nouvelle manche');
    sa.close(); sb.close(); a.cloud.stop(); b.cloud.stop();
  });

  it('un joueur qui quitte donne la victoire à l’autre', async () => {
    const dictionary = loadDictionary();
    const a = device('windows'); const b = device('android');
    await a.cloud.whenReady(); await b.cloud.whenReady();
    await a.cloud.signUp(`h2-${stamp}@test.fr`, 'motdepasse');
    await b.cloud.signUp(`i2-${stamp}@test.fr`, 'motdepasse');
    await until(() => !!a.cloud.user && !!b.cloud.user, 'deux comptes');
    let va: GameView = initialView('duel', 5); let vb: GameView = initialView('duel', 5);
    const code = await createDuel(a.cloud.db, a.cloud.user!.uid, 'Léa', 5);
    const sa = new DuelSession(a.cloud.db, code, a.cloud.user!.uid, dictionary, (m) => { va = reduce(va, m); }, a.kv);
    await joinDuel(b.cloud.db, code, b.cloud.user!.uid, 'Tom');
    const sb = new DuelSession(b.cloud.db, code, b.cloud.user!.uid, dictionary, (m) => { vb = reduce(vb, m); }, b.kv);
    sa.send({ v: 1, t: 'setWord', word: 'pomme' }); sb.send({ v: 1, t: 'setWord', word: 'poire' });
    await until(() => va.phase === 'playing' && vb.phase === 'playing', 'partie commencée');
    sb.send({ v: 1, t: 'leave' });
    await until(() => !!va.end, 'fin vue par l’hôte');
    expect(va.end).toMatchObject({ winner: 'you', reason: 'left', opponentWord: 'poire' });
    sa.close(); a.cloud.stop(); b.cloud.stop();
  });

  it('une appli modifiée qui change de mot en cours de partie est repérée', async () => {
    const dictionary = loadDictionary();
    const a = device('windows'); const b = device('android');
    await a.cloud.whenReady(); await b.cloud.whenReady();
    await a.cloud.signUp(`h3-${stamp}@test.fr`, 'motdepasse');
    await b.cloud.signUp(`i3-${stamp}@test.fr`, 'motdepasse');
    await until(() => !!a.cloud.user && !!b.cloud.user, 'deux comptes');
    let va: GameView = initialView('duel', 5); let vb: GameView = initialView('duel', 5);
    const cheats: string[] = [];
    const code = await createDuel(a.cloud.db, a.cloud.user!.uid, 'Léa', 5);
    const sa = new DuelSession(a.cloud.db, code, a.cloud.user!.uid, dictionary, (m) => { va = reduce(va, m); }, a.kv, { onCheat: (n) => cheats.push(n) });
    await joinDuel(b.cloud.db, code, b.cloud.user!.uid, 'Tom');
    const sb = new DuelSession(b.cloud.db, code, b.cloud.user!.uid, dictionary, (m) => { vb = reduce(vb, m); }, b.kv);
    sa.send({ v: 1, t: 'setWord', word: 'pomme' }); sb.send({ v: 1, t: 'setWord', word: 'poire' });
    await until(() => va.phase === 'playing' && vb.phase === 'playing', 'partie commencée');
    // Le tricheur remplace son mot en secret (sans toucher à l'empreinte déjà publiée).
    const key = [...b.kv.keys()].find((k) => k.startsWith('dmm.') === false && k.includes(code))!;
    b.kv.set(key, JSON.stringify({ ...JSON.parse(b.kv.get(key)!), original: 'zebre', normalized: 'ZEBRE' }));
    if (!va.yourTurn) { sb.send({ v: 1, t: 'guessLetter', letter: 'A', seq: 0 }); await until(() => va.yourTurn, 'tour de l’hôte'); }
    sa.send({ v: 1, t: 'guessWord', word: 'ZEBRE', seq: 0 });
    await until(() => !!va.end, 'fin');
    await until(() => cheats.length > 0, 'triche repérée');
    expect(cheats).toEqual(['Tom']);
    sa.close(); sb.close(); a.cloud.stop(); b.cloud.stop();
  });

  it('cœurs de mensonge : on ment, on se fait démasquer, et ce n’est pas compté comme triche', async () => {
    const dictionary = loadDictionary();
    const a = device('windows'); const b = device('android');
    await a.cloud.whenReady(); await b.cloud.whenReady();
    await a.cloud.signUp(`h4-${stamp}@test.fr`, 'motdepasse');
    await b.cloud.signUp(`i4-${stamp}@test.fr`, 'motdepasse');
    await until(() => !!a.cloud.user && !!b.cloud.user, 'deux comptes');
    let va: GameView = initialView('duel', 6); let vb: GameView = initialView('duel', 6);
    const cheats: string[] = [];
    let bLied = false;
    const code = await createDuel(a.cloud.db, a.cloud.user!.uid, 'Léa', 6, true);
    let sa: DuelSession; let sb: DuelSession;
    sa = new DuelSession(a.cloud.db, code, a.cloud.user!.uid, dictionary, (m) => {
      va = reduce(va, m);
      if (m.t === 'letterAsked') setTimeout(() => sa.send({ v: 1, t: 'answerLetter', lie: false }), 10);
    }, a.kv, { onCheat: (n) => cheats.push(n) });
    await joinDuel(b.cloud.db, code, b.cloud.user!.uid, 'Tom');
    sb = new DuelSession(b.cloud.db, code, b.cloud.user!.uid, dictionary, (m) => {
      vb = reduce(vb, m);
      // Tom ment une fois, sur le M.
      if (m.t === 'letterAsked') { const lie = m.letter === 'M' && !bLied; if (lie) bLied = true; setTimeout(() => sb.send({ v: 1, t: 'answerLetter', lie }), 10); }
    }, b.kv, { onCheat: (n) => cheats.push(n) });
    sa.send({ v: 1, t: 'setWord', word: 'ballon' }); sb.send({ v: 1, t: 'setWord', word: 'maison' });
    await until(() => va.phase === 'playing' && vb.phase === 'playing', 'partie commencée');
    await until(() => va.coeurs === 2 && vb.coeurs === 2, 'cœurs annoncés');
    const planA = ['M', 'M', 'A', 'I', 'S', 'O', 'N'];
    const planB = ['Z', 'W', 'K', 'Y', 'X', 'J', 'Q', 'H'];
    let exposed = false;
    for (let i = 0; i < 60 && (va.phase !== 'finished' || vb.phase !== 'finished'); i++) {
      for (const [s, v, plan] of [[sa, () => va, planA], [sb, () => vb, planB]] as const) {
        if (v().phase === 'playing' && v().yourTurn && !v().waiting && plan.length) {
          const L = plan.shift()!;
          const moves = v().me.moves;
          s.send({ v: 1, t: 'guessLetter', letter: L, seq: 0 });
          await until(() => v().me.moves > moves || v().phase === 'finished', 'coup résolu');
          if (va.exposed?.who === 'theirs') exposed = true;
        }
      }
      await new Promise((r) => setTimeout(r, 30));
    }
    await until(() => !!va.lies && !!vb.lies, 'mensonges dévoilés');
    expect(bLied).toBe(true);
    expect(exposed).toBe(true);
    expect(va.lies).toEqual({ yours: [], theirs: ['M'] });
    expect(vb.lies).toEqual({ yours: ['M'], theirs: [] });
    expect(vb.myLies).toBe(1);
    await new Promise((r) => setTimeout(r, 500));
    expect(cheats).toEqual([]);
    sa.close(); sb.close(); a.cloud.stop(); b.cloud.stop();
  });

  it('version 1.2 : options en anglais, avatars, temps écoulé, et plus de mensonge sans cœur', async () => {
    const en = new Dictionary(JSON.parse(fs.readFileSync(new URL('../../web/public/dict.en.json', import.meta.url), 'utf8')) as DictFile);
    const a = device('windows'); const b = device('android');
    await a.cloud.whenReady(); await b.cloud.whenReady();
    await a.cloud.signUp(`h5-${stamp}@test.fr`, 'motdepasse');
    await b.cloud.signUp(`i5-${stamp}@test.fr`, 'motdepasse');
    await until(() => !!a.cloud.user && !!b.cloud.user, 'deux comptes');
    const code = await createDuel(a.cloud.db, a.cloud.user!.uid, 'Léa', 5, true, { langue: 'en', niveau: 'simples', delai: 60 }, '🦊');
    expect(await joinDuel(b.cloud.db, code, b.cloud.user!.uid, 'Tom', 'data:image/jpeg;base64,AAAA')).toBe(true);
    // Celui qui rejoint lit les options avant d'entrer.
    const g = await readDuel(b.cloud.db, code);
    expect(g?.options).toEqual({ langue: 'en', niveau: 'simples', delai: 60 });
    expect(g?.host.avatar).toBe('🦊');
    expect(g?.guest?.avatar).toBe('data:image/jpeg;base64,AAAA');
    let va: GameView = initialView('duel', 5); let vb: GameView = initialView('duel', 5);
    const cheats: string[] = [];
    const tomLies: string[] = [];
    const sa = new DuelSession(a.cloud.db, code, a.cloud.user!.uid, en, (m) => {
      va = reduce(va, m);
      if (m.t === 'letterAsked') setTimeout(() => sa.send({ v: 1, t: 'answerLetter', lie: false }), 10);
    }, a.kv, { onCheat: (n) => cheats.push(n) });
    const sb = new DuelSession(b.cloud.db, code, b.cloud.user!.uid, en, (m) => {
      vb = reduce(vb, m);
      // Tom veut mentir à chaque fois : avec 1 seul cœur (5 lettres), seul le premier mensonge passe.
      if (m.t === 'letterAsked') { tomLies.push(`${m.letter}:${m.coeurs}`); setTimeout(() => sb.send({ v: 1, t: 'answerLetter', lie: true }), 10); }
    }, b.kv, { onCheat: (n) => cheats.push(n) });
    sb.send({ v: 1, t: 'setWord', word: 'snack' });
    sa.send({ v: 1, t: 'setWord', word: 'fleur' });
    await new Promise((r) => setTimeout(r, 600));
    expect(va.wordError).toMatch(/n'existe pas/);
    sa.send({ v: 1, t: 'setWord', word: 'house' });
    await until(() => va.phase === 'playing' && vb.phase === 'playing', 'partie commencée');
    // Celui dont c'est le tour laisse passer son temps.
    const [s1, v1, v2] = va.yourTurn ? [sa, () => va, () => vb] as const : [sb, () => vb, () => va] as const;
    s1.send({ v: 1, t: 'pass', seq: 0 });
    await until(() => !v1().yourTurn && v2().yourTurn, 'tour passé');
    expect(v1().announce).toMatch(/Temps écoulé : tu passes ton tour/);
    expect(v2().announce).toMatch(/passe son tour/);
    const planA = ['S', 'S', 'N', 'A', 'C', 'K'];
    const planB = ['Z', 'W', 'Q', 'J', 'X', 'Y', 'V'];
    for (let i = 0; i < 60 && (va.phase !== 'finished' || vb.phase !== 'finished'); i++) {
      for (const [s, v, plan] of [[sa, () => va, planA], [sb, () => vb, planB]] as const) {
        if (v().phase === 'playing' && v().yourTurn && !v().waiting && plan.length) {
          const L = plan.shift()!;
          const moves = v().me.moves;
          s.send({ v: 1, t: 'guessLetter', letter: L, seq: 0 });
          await until(() => v().me.moves > moves || v().phase === 'finished', 'coup résolu');
        }
      }
      await new Promise((r) => setTimeout(r, 30));
    }
    await until(() => !!va.lies && !!vb.lies, 'mensonges dévoilés');
    // Le second S a été demandé avec 0 cœur : la question est posée, mais la vérité part.
    expect(tomLies.slice(0, 2)).toEqual(['S:1', 'S:0']);
    expect(vb.lies).toEqual({ yours: ['S'], theirs: [] });
    expect(va.end?.winner).toBe('you');
    await new Promise((r) => setTimeout(r, 500));
    expect(cheats).toEqual([]);
    sa.close(); sb.close(); a.cloud.stop(); b.cloud.stop();
  });
});
