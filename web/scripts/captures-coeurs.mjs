// Captures des écrans « cœurs de mensonge » (4 styles × clair/sombre, téléphone et PC).
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const URL = process.env.URL ?? 'http://127.0.0.1:4173/';
const OUT = process.argv[2] ?? 'captures-coeurs';
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch();
const problems = [];
const errors = [];
for (const style of ['papier', 'bois', 'plat', 'pate']) for (const theme of ['light', 'dark']) for (const [w, hh] of [[360, 760], [1280, 800]]) {
  const p = await (await b.newContext({ viewport: { width: w, height: hh } })).newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(URL); await p.waitForSelector('.hero');
  await p.evaluate(([style, theme]) => { window.__dmm.store.setReglages({ style, theme, n: 7, coeurs: true, level: 'hard' }); window.__dmm.store.setProfil({ name: 'Léa' }); }, [style, theme]);
  const shot = async (name) => {
    await p.waitForTimeout(450);
    if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) problems.push(`${name}-${style}-${theme}-${w}`);
    await p.screenshot({ path: `${OUT}/${name}-${style}-${theme}-${w}.png` });
  };
  await p.evaluate(() => window.__dmm.go('R1')); await shot('R1');
  await p.getByRole('button', { name: "C'est parti" }).click();
  await p.fill('#mot-secret', 'voiture'); await p.keyboard.press('Enter');
  await p.waitForSelector('.jeu', { timeout: 15000 });
  let asked = false, j2 = false;
  const veutFin = style === 'papier' || style === 'pate';
  const t0 = Date.now();
  for (let i = 0; (veutFin ? Date.now() - t0 < 150000 : !j2 || i < 8) && !(await p.locator('text=Revanche').count()); i++) {
    const q = p.locator('.voile.question');
    if (await q.count()) {
      if (!asked) { await shot('question'); asked = true; }
      const lie = p.locator('.voile.question .btn.mentir');
      await ((await lie.count()) ? lie : p.locator('.voile.question .btn')).first().click().catch(() => {});
      await p.waitForTimeout(120);
      if (await p.locator('.toast').count() && !j2) { await shot('J2-mensonge'); j2 = true; }
      continue;
    }
    const free = p.locator('.touche.libre');
    if (await free.count()) await free.first().click().catch(() => {});
    else { const d = p.locator('.touche.doute'); if (await d.count()) await d.nth(Math.floor(Math.random() * (await d.count()))).click().catch(() => {}); }
    await p.waitForTimeout(120);
    if (i === 6) await shot('J2');
  }
  if (veutFin) { await p.waitForSelector('text=Revanche', { timeout: 5000 }); await shot('J3'); }
  await p.close();
}
await b.close();
console.log(problems.length ? 'Débordements : ' + problems.join(', ') : 'Aucun débordement horizontal.');
console.log('Erreurs : ' + (errors.join(' | ') || 'aucune'));
