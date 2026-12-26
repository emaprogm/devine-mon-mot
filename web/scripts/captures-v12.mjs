// Captures des écrans de la version 1.2, en clair et en sombre : node scripts/captures-v12.mjs (aperçu sur 4173)
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const URL = process.env.URL ?? 'http://127.0.0.1:4173/';
const OUT = process.env.OUT ?? '../captures/v1.2';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const errors = [];
const debordements = [];
for (const style of ['papier', 'bois', 'plat', 'pate']) for (const theme of ['light', 'dark']) for (const w of [360, 1280]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: w === 360 ? 780 : 820 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL);
  await page.waitForSelector('.hero');
  await page.evaluate(([s, t]) => { const d = window.__dmm; d.store.setReglages({ style: s, theme: t, coeurs: true, delai: 60, langue: 'fr-pur', niveauMots: 'simples' }); d.store.setProfil({ name: 'Léa', avatar: '🦊' }); d.render(); }, [style, theme]);
  const shot = async (name) => {
    const over = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    if (over) debordements.push(`${name} ${style} ${theme} ${w}`);
    await page.screenshot({ path: `${OUT}/${name}-${style}-${theme}-${w}.png`, fullPage: true });
  };
  for (const r of ['A2', 'A2T', 'A2S', 'A2O', 'S2', 'R1']) { await page.evaluate((x) => window.__dmm.go(x), r); await page.waitForTimeout(150); await shot(r); }
  // Partie : question sans cœur restant.
  await page.evaluate(() => window.__dmm.go('R1'));
  await page.getByRole('button', { name: "C'est parti" }).click();
  await page.waitForSelector('.propositions .btn');
  await shot('J1');
  await page.locator('.propositions .btn').first().click();
  await page.waitForSelector('.jeu');
  await page.evaluate(() => { const d = window.__dmm; const v = d.view; d.view = { ...v, phase: 'playing', yourTurn: true, waiting: null, coeurs: 2, myLies: 2 }; d.render(); });
  await page.waitForTimeout(150);
  await shot('J2');
  await page.evaluate(() => { const d = window.__dmm; const v = d.view; const L = v.myWord.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase()[0]; d.view = { ...v, yourTurn: false, question: { letter: L, coeurs: 0 } }; d.render(); });
  await page.waitForTimeout(150);
  await shot('question-sans-coeur');
  await ctx.close();
}
await browser.close();
console.log('erreurs :', errors.length ? errors.join(' | ') : 'aucune');
console.log('débordements :', debordements.length ? debordements.join(', ') : 'aucun');
