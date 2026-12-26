// Captures des écrans en ligne (compte, duel, administration) branchés aux émulateurs.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const URL = process.env.URL ?? 'http://127.0.0.1:4174/';
const OUT = process.argv[2] ?? 'captures-en-ligne';
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch();
const stamp = Date.now().toString(36);
const problems = [];
const visible = (p) => p.waitForFunction(() => [...document.querySelectorAll('.sync')].some((e) => e.classList.contains('synchronise') && e.offsetParent), null, { timeout: 20000 });
for (const theme of ['light', 'dark']) {
  for (const [w, hgt] of [[360, 760], [412, 900], [1280, 800]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: hgt }, colorScheme: theme });
    const p = await ctx.newPage();
    await p.goto(URL); await p.waitForSelector('.hero');
    const shot = async (name) => {
      await p.waitForTimeout(250);
      const over = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
      if (over) problems.push(`${name} ${w} ${theme}`);
      await p.screenshot({ path: `${OUT}/${name}-${w}-${theme}.png`, fullPage: true });
    };
    await p.evaluate(() => window.__dmm.store.setProfil({ name: 'Léa' }));
    await p.evaluate(() => window.__dmm.go('D1')); await shot('D1-sans-compte');
    await p.evaluate(() => window.__dmm.go('A2'));
    await p.locator('#email').scrollIntoViewIfNeeded(); await shot('A2-connexion');
    await p.fill('#email', `cap-${w}-${theme}-${stamp}@test.fr`); await p.fill('#mdp', 'court');
    await p.getByRole('button', { name: 'Créer un compte' }).click();
    await p.waitForSelector('.bandeau.erreur'); await shot('A2-erreur');
    await p.fill('#mdp', 'motdepasse'); await p.getByRole('button', { name: 'Créer un compte' }).click();
    await p.waitForSelector('text=Identifiant du compte', { timeout: 20000 }); await visible(p);
    await shot('A2-connecte');
    await p.getByRole('button', { name: 'Se déconnecter' }).click(); await shot('A2-deconnexion');
    await p.getByRole('button', { name: 'Annuler' }).click();
    const uid = (await p.locator('text=Identifiant du compte').textContent()).split(':').pop().trim();
    await fetch(`http://127.0.0.1:8080/v1/projects/demo-devine-mon-mot/databases/(default)/documents/admins?documentId=${uid}`, { method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: '{"fields":{}}' });
    await p.reload(); await p.waitForSelector('.hero'); await visible(p); await shot('E2-synchronise');
    await p.evaluate(() => window.__dmm.go('D1'));
    await p.getByRole('button', { name: 'Créer la partie' }).click();
    await p.waitForSelector('.qr svg', { timeout: 20000 }); await shot('D2-en-ligne');
    await p.goBack(); await p.waitForTimeout(300);
    await p.evaluate(() => window.__dmm.go('A2'));
    await p.waitForSelector('button:has-text("Administration")', { timeout: 20000 });
    await p.evaluate(() => window.__dmm.go('ADM'));
    await p.waitForFunction(() => /Cette page a utilisé/.test(document.body.textContent ?? ''), null, { timeout: 20000 });
    await shot('ADM');
    await ctx.setOffline(true); await p.waitForTimeout(1500);
    await p.evaluate(() => window.__dmm.go('E2')); await shot('E2-hors-ligne');
    await ctx.close();
  }
}
await b.close();
console.log(problems.length ? 'Débordements : ' + problems.join(', ') : 'Aucun débordement horizontal.');
