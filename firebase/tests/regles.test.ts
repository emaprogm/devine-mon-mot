// Règles de sécurité, testées sur l'émulateur Firestore.
import fs from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getCountFromServer, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-devine-mon-mot', firestore: { rules: fs.readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 } });
});
afterAll(async () => { await env.cleanup(); });
beforeEach(async () => { await env.clearFirestore(); });

const fiche = (id: string, updatedAt: number) => ({ id, kind: 'partie', format: 1, createdAt: 1, updatedAt, deleted: false, data: { won: true } });
const as = (uid: string) => env.authenticatedContext(uid).firestore();
const pl = (uid: string, name: string) => ({ uid, name, commit: null, reveal: null, rematch: null, lastSeen: 1 });
const game = (host = 'lea') => ({ v: 1, code: 'ABCD', n: 6, round: 0, status: 'waiting', host: pl(host, 'Léa'), guest: null, members: [host], turn: null, premier: null,
  startedAt: null, endedAt: null, winner: null, reason: null, createdAt: 1, updatedAt: 1 });

describe('fiches privées', () => {
  it('chacun lit et écrit ses fiches, jamais celles des autres', async () => {
    await assertSucceeds(setDoc(doc(as('lea'), 'users/lea/fiches/p1'), fiche('p1', 5)));
    await assertSucceeds(getDoc(doc(as('lea'), 'users/lea/fiches/p1')));
    await assertFails(getDoc(doc(as('tom'), 'users/lea/fiches/p1')));
    await assertFails(setDoc(doc(as('tom'), 'users/lea/fiches/p2'), fiche('p2', 5)));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'users/lea/fiches/p1')));
  });
  it('une version plus ancienne ne remplace pas une plus récente, et rien ne s’efface', async () => {
    const db = as('lea');
    await assertSucceeds(setDoc(doc(db, 'users/lea/fiches/p1'), fiche('p1', 5)));
    await assertFails(setDoc(doc(db, 'users/lea/fiches/p1'), fiche('p1', 4)));
    await assertSucceeds(setDoc(doc(db, 'users/lea/fiches/p1'), { ...fiche('p1', 6), deleted: true }));
    await assertFails(setDoc(doc(db, 'users/lea/fiches/p3'), { ...fiche('p3', 1), secret: 'x' }));
  });
});

describe('administrateur', () => {
  it('seul un compte inscrit dans admins lit les comptes et les problèmes signalés', async () => {
    await env.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), 'admins/chef'), { ok: true });
      await setDoc(doc(c.firestore(), 'users/lea'), { name: 'Léa', platform: 'android', version: '1.0.0' });
      await setDoc(doc(c.firestore(), 'users/lea/fiches/p1'), fiche('p1', 1));
    });
    await assertSucceeds(getCountFromServer(collection(as('chef'), 'users')));
    await assertSucceeds(getDoc(doc(as('chef'), 'users/lea')));
    await assertFails(getDoc(doc(as('chef'), 'users/lea/fiches/p1')));
    await assertFails(getDocs(collection(as('tom'), 'users')));
    await assertSucceeds(setDoc(doc(as('tom'), 'erreurs/e1'), { uid: 'tom', message: 'oups', version: '1.0.0', platform: 'windows', at: 1 }));
    await assertFails(getDocs(collection(as('tom'), 'erreurs')));
    await assertSucceeds(getDocs(collection(as('chef'), 'erreurs')));
    await assertFails(setDoc(doc(as('tom'), 'admins/tom'), { ok: true }));
  });
});

describe('duel', () => {
  it('créer, rejoindre une seule fois, et personne d’autre ne lit les coups', async () => {
    await assertSucceeds(setDoc(doc(as('lea'), 'games/ABCD'), game()));
    await assertFails(setDoc(doc(as('lea'), 'games/ABCE'), { ...game(), code: 'ABCD' }));
    await assertSucceeds(updateDoc(doc(as('tom'), 'games/ABCD'), { guest: pl('tom', 'Tom'), members: ['lea', 'tom'], status: 'choosing', updatedAt: 2 }));
    await assertFails(updateDoc(doc(as('zoe'), 'games/ABCD'), { guest: pl('zoe', 'Zoé'), members: ['lea', 'zoe'], status: 'choosing', updatedAt: 3 }));
    await env.withSecurityRulesDisabled(async (c) => {
      await updateDoc(doc(c.firestore(), 'games/ABCD'), { status: 'playing', turn: 'host', premier: 'host' });
      await setDoc(doc(c.firestore(), 'games/ABCD/coups/0-001'), { round: 0, idx: 1, by: 'host', kind: 'letter', value: 'A', result: null, at: 1 });
    });
    await assertSucceeds(getDoc(doc(as('tom'), 'games/ABCD/coups/0-001')));
    await assertFails(getDoc(doc(as('zoe'), 'games/ABCD/coups/0-001')));
    await assertFails(getDocs(collection(as('zoe'), 'games')));
  });
  it('on ne joue qu’à son tour, on ne répond qu’aux coups de l’autre, on ne touche pas à la part de l’autre', async () => {
    await env.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), 'games/ABCD'), { ...game(), guest: pl('tom', 'Tom'), members: ['lea', 'tom'], status: 'playing', turn: 'host', premier: 'host' });
    });
    const coup = (by: string, idx: number) => ({ round: 0, idx, by, kind: 'letter', value: 'E', result: null, at: 1 });
    await assertFails(setDoc(doc(as('tom'), 'games/ABCD/coups/0-001'), coup('guest', 1)));
    await assertFails(setDoc(doc(as('lea'), 'games/ABCD/coups/0-001'), coup('guest', 1)));
    await assertSucceeds(setDoc(doc(as('lea'), 'games/ABCD/coups/0-001'), coup('host', 1)));
    await assertFails(updateDoc(doc(as('lea'), 'games/ABCD/coups/0-001'), { result: { positions: [] } }));
    await assertSucceeds(updateDoc(doc(as('tom'), 'games/ABCD/coups/0-001'), { result: { positions: [] } }));
    await assertFails(updateDoc(doc(as('tom'), 'games/ABCD/coups/0-001'), { result: { positions: [1] } }));
    await assertFails(updateDoc(doc(as('lea'), 'games/ABCD'), { 'guest.name': 'Pirate' }));
    await assertFails(updateDoc(doc(as('lea'), 'games/ABCD'), { members: ['lea', 'zoe'] }));
    await assertSucceeds(updateDoc(doc(as('lea'), 'games/ABCD'), { 'host.lastSeen': 9 }));
  });
});
