// Parcours en ligne dans de vrais navigateurs, branchés aux émulateurs Firebase.
// Prérequis : émulateurs lancés (dossier firebase : npm run emulateurs) et
// version « emulateur » servie sur 4174 (npx vite build --mode emulateur --outDir dist-emu ; npx vite preview --outDir dist-emu --port 4174).
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const URL = process.env.URL ?? 'http://127.0.0.1:4174/';
const ok = [], ko = [];
const check = (c, l) => (c ? ok : ko).push(l);
const stamp = Date.now().toString(36);
const browser = await chromium.launch();
const errors = [];

async function device(w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL);
  await page.waitForSelector('.hero');
  return page;
}
async function signUp(page, email, name) {
  await page.evaluate((n) => window.__dmm.store.setProfil({ name: n }), name);
  await page.evaluate(() => window.__dmm.go('A2'));
  await page.fill('#email', email);
  await page.fill('#mdp', 'motdepasse');
  await page.getByRole('button', { name: 'Créer un compte' }).click();
  await page.waitForSelector('text=Connecté', { timeout: 20000 });
  await page.waitForFunction(() => [...document.querySelectorAll('.sync')].some((e) => e.classList.contains('synchronise') && e.offsetParent), null, { timeout: 20000 });
}

const pc = await device(1280, 800);
const tel = await device(390, 844);
await pc.evaluate(() => window.__dmm.go('D1'));
check(await pc.locator('text=connecte-toi d’abord').count() === 1, 'sans compte : le duel demande de se connecter');
await signUp(pc, `lea-${stamp}@test.fr`, 'Léa');
check(true, 'PC : compte créé, état « Synchronisé » visible');
await signUp(tel, `tom-${stamp}@test.fr`, 'Tom');
check(true, 'téléphone : compte créé');

// Duel
await pc.evaluate(() => window.__dmm.go('D1'));
await pc.getByRole('button', { name: 'Créer la partie' }).click();
await pc.waitForSelector('.qr svg', { timeout: 20000 });
const code = (await pc.locator('.cases.g8 b').allTextContents()).join('');
check(/^[A-Z]{4}$/.test(code), `PC : partie créée, code ${code}`);
await tel.evaluate(() => window.__dmm.go('D3'));
await tel.fill('#code', 'ZZZZ');
await tel.getByRole('button', { name: /Rejoindre/ }).last().click();
await tel.waitForSelector('.bandeau.erreur');
check((await tel.locator('.bandeau.erreur').textContent()).includes('Aucune partie'), 'mauvais code : message clair');
await tel.fill('#code', code);
await tel.getByRole('button', { name: /Rejoindre/ }).last().click();
await tel.waitForSelector('#mot-secret', { timeout: 20000 });
await pc.waitForSelector('#mot-secret', { timeout: 20000 });
check(true, 'les deux appareils arrivent au choix du mot');
await pc.fill('#mot-secret', 'ballon'); await pc.keyboard.press('Enter');
await tel.fill('#mot-secret', 'maison'); await tel.keyboard.press('Enter');
await pc.waitForSelector('.jeu', { timeout: 20000 }); await tel.waitForSelector('.jeu', { timeout: 20000 });
check(true, 'partie commencée des deux côtés');
const order = 'AEIOUSNLBMTRCDP'.split('');
for (let i = 0; i < 60; i++) {
  if (await pc.locator('text=Revanche').count() && await tel.locator('text=Revanche').count()) break;
  for (const p of [pc, tel]) {
    const free = p.locator('.touche.libre');
    if (await free.count()) {
      const labels = await free.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
      const L = order.find((x) => labels.includes(x)) ?? labels[0];
      await p.locator(`.touche.libre[aria-label="${L}"]`).click().catch(() => {});
    }
  }
  await pc.waitForTimeout(300);
}
const endPc = await pc.locator('.t-accent').first().textContent();
const endTel = await tel.locator('.t-accent').first().textContent();
check(!!endPc && !!endTel && endPc !== endTel, `fin de partie des deux côtés (« ${endPc} » / « ${endTel} »)`);
check((await pc.locator('.panneau.centre').first().locator('.cases b').allTextContents()).join('') === 'MAISON', 'le PC voit le mot du téléphone à la fin');
check(await pc.locator('text=ne correspondent pas').count() === 0, 'aucune triche signalée entre deux applis honnêtes');
await pc.getByRole('button', { name: 'Revanche' }).click();
await tel.waitForSelector('text=veut', { timeout: 20000 }).catch(() => {});
await tel.getByRole('button', { name: 'Revanche' }).click();
await pc.waitForSelector('#mot-secret', { timeout: 20000 }); await tel.waitForSelector('#mot-secret', { timeout: 20000 });
check(true, 'revanche : retour au choix du mot des deux côtés');
await tel.getByRole('button', { name: 'Quitter' }).first().click();
await tel.getByRole('button', { name: 'Quitter' }).last().click();
await pc.waitForSelector('text=Revanche', { timeout: 30000 });
check(await pc.locator('.t-accent').first().textContent().then((x) => /quitté/.test(x)), 'le téléphone quitte : le PC gagne');

// Profil : le duel est compté, et la synchro amène la partie sur un 2e appareil du même compte.
await pc.evaluate(() => window.__dmm.go('S1'));
const playedPc = (await pc.locator('.tuiles.pc-seul .valeur').allTextContents())[0];
check(Number(playedPc) >= 2, `profil PC : ${playedPc} parties en ligne enregistrées`);
const pc2 = await device(412, 900);
await pc2.evaluate(() => window.__dmm.go('A2'));
await pc2.fill('#email', `lea-${stamp}@test.fr`); await pc2.fill('#mdp', 'motdepasse');
await pc2.getByRole('button', { name: 'Se connecter' }).click();
await pc2.waitForFunction(() => [...document.querySelectorAll('.sync')].some((e) => e.classList.contains('synchronise') && e.offsetParent), null, { timeout: 20000 });
await pc2.evaluate(() => window.__dmm.go('S1'));
await pc2.waitForFunction((n) => document.querySelector('.tuiles.tel-seul .valeur')?.textContent === n, playedPc, { timeout: 20000 }).catch(() => {});
check((await pc2.locator('.tuiles.tel-seul .valeur').first().textContent()) === playedPc, 'deuxième appareil du même compte : les parties sont arrivées');

// Déconnexion : message clair, rien d'effacé.
await pc2.evaluate(() => window.__dmm.go('A2'));
await pc2.getByRole('button', { name: 'Se déconnecter' }).click();
check(await pc2.locator('text=Rien n’est effacé').count() === 1, 'déconnexion : avertissement « rien n’est effacé »');
await pc2.getByRole('button', { name: 'Se déconnecter' }).last().click();
await pc2.waitForSelector('#email');
check(true, 'déconnecté');

// Administration : on rend le compte de Léa administrateur (comme dans la console).
await pc.evaluate(() => window.__dmm.go('A2'));
const idText = await pc.locator('text=Identifiant du compte').textContent();
const leaUid = idText.split(':').pop().trim();
const r = await fetch(`http://127.0.0.1:8080/v1/projects/demo-devine-mon-mot/databases/(default)/documents/admins?documentId=${leaUid}`, {
  method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { ok: { booleanValue: true } } }),
});
check(r.ok, `compte administrateur créé (${r.status} ${r.ok ? '' : await r.text()})`);
await pc.reload(); await pc.waitForSelector('.hero');
await pc.waitForFunction(() => [...document.querySelectorAll('.sync')].some((e) => e.classList.contains('synchronise') && e.offsetParent), null, { timeout: 20000 }).catch(() => {});
check(await pc.evaluate(() => [...document.querySelectorAll('.sync')].some((e) => e.classList.contains('synchronise'))), 'après redémarrage de l’appli : toujours connecté');
await pc.evaluate(() => window.__dmm.go('A2'));
await pc.waitForSelector('button:has-text("Administration")', { timeout: 20000 }).catch(() => {});
if (!(await pc.locator('button:has-text("Administration")').count())) { console.log(ok.join('\n'), ko, leaUid, await pc.locator('.compte, main').first().textContent()); process.exit(1); }
await pc.getByRole('button', { name: 'Administration' }).click();
await pc.waitForSelector('text=connectés maintenant');
await pc.waitForFunction(() => /Cette page a utilisé/.test(document.body.textContent ?? ''), null, { timeout: 20000 });
const tiles = await pc.locator('.tuile').evaluateAll((els) => els.map((e) => e.textContent));
check(tiles.some((x) => /^\d+comptes au total$/.test(x) && Number(x.match(/^\d+/)[0]) >= 2), `administration : chiffres affichés (${tiles.slice(0, 4).join(' | ')})`);
await pc.screenshot({ path: process.env.CAPTURE ?? '/tmp/claude-0/admin.png' });
const telAdmin = await tel.evaluate(() => { window.__dmm.go('ADM'); return document.body.textContent.includes('connectés maintenant'); });
check(!telAdmin, 'un compte ordinaire n’a pas accès à l’administration');

check(errors.length === 0, `aucune erreur dans les pages (${errors.join(' | ')})`);
await browser.close();
console.log(ok.map((x) => '✓ ' + x).join('\n'));
if (ko.length) { console.log(ko.map((x) => '✗ ' + x).join('\n')); process.exit(1); }
