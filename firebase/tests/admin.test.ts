// L'espace administrateur lit les chiffres ; un compte ordinaire est refusé.
import fs from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc } from 'firebase/firestore';
import { describe, expect, it } from 'vitest';
import { Store, type KV } from '../../web/src/data/store.js';
import { Cloud } from '../../web/src/sync/cloud.js';
import { loadAdminStats } from '../../web/src/sync/admin.js';

const config = { apiKey: 'demo-key', authDomain: 'demo-devine-mon-mot.firebaseapp.com', projectId: 'demo-devine-mon-mot', appId: 'demo' };
const emulator = { auth: 'http://127.0.0.1:9099', firestoreHost: '127.0.0.1', firestorePort: 8080 };
const memKV = (): KV => { const m = new Map<string, string>(); return { get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v), remove: (k) => void m.delete(k), keys: () => [...m.keys()] }; };
const until = async (c: () => boolean, ms = 20000) => { const t = Date.now(); while (!c()) { if (Date.now() - t > ms) throw new Error('délai'); await new Promise((r) => setTimeout(r, 50)); } };
const stamp = Date.now().toString(36);

describe('administration', () => {
  it('l’administrateur voit les chiffres, un joueur ordinaire non', async () => {
    const env = await initializeTestEnvironment({ projectId: 'demo-devine-mon-mot', firestore: { rules: fs.readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 } });
    const a = new Cloud(new Store(memKV()), { config, emulator, platform: 'windows', version: '1.0.0', memoryCache: true });
    const b = new Cloud(new Store(memKV()), { config, emulator, platform: 'android', version: '1.0.0', memoryCache: true });
    await a.whenReady(); await b.whenReady();
    await a.signUp(`admin-${stamp}@test.fr`, 'motdepasse');
    await b.signUp(`joueur-${stamp}@test.fr`, 'motdepasse');
    await until(() => a.state === 'synchronise' && b.state === 'synchronise');
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'admins', a.user!.uid), { ok: true }));
    await new Promise((r) => setTimeout(r, 500));
    const st = await loadAdminStats(a.db);
    expect(st.comptes).toBeGreaterThanOrEqual(2);
    expect(st.connectes).toBeGreaterThanOrEqual(2);
    expect(st.plateformes.android).toBeGreaterThanOrEqual(1);
    await expect(loadAdminStats(b.db)).rejects.toThrow();
    a.stop(); b.stop();
  });
});
