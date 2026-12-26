// Captures d'écran de tous les écrans : node scripts/captures.mjs <dossier> [largeurs] [themes] [styles]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs';
const out = process.argv[2] ?? 'captures';
const widths = (process.argv[3] ?? '360,390,412,1280').split(',').map(Number);
const themes = (process.argv[4] ?? 'light,dark').split(',');
const styles = (process.argv[5] ?? 'papier').split(',');
const only = process.argv[6] ? process.argv[6].split(',') : null;
fs.mkdirSync(out, { recursive: true });
const URL = process.env.URL ?? 'http://127.0.0.1:4173/';
const browser = await chromium.launch();
const problems = [];
for (const style of styles) for (const theme of themes) for (const w of widths) {
  const pc = w >= 900;
  const ctx = await browser.newContext({ viewport: { width: w, height: pc ? 800 : 844 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(`${w} ${theme}: ${e.message}`));
  await page.goto(URL);
  await page.waitForFunction(() => document.querySelector('.hero'));
  await page.evaluate(([s, t]) => { const d = window.__dmm; d.store.setProfil({ name: 'Léa' }); d.store.setReglages({ style: s, theme: t, n: 6, level: 'medium' }); d.render(); }, [style, theme]);
  const shot = async (name) => {
    if (only && !only.includes(name)) return;
    await page.waitForTimeout(120);
    const f = `${out}/${name}-${style}-${theme}-${w}.png`;
    await page.screenshot({ path: f, fullPage: false });
    // Rien ne doit déborder en largeur.
    const over = await page.evaluate(() => {
      const W = document.documentElement.clientWidth; const bad = [];
      for (const el of document.querySelectorAll('#app *')) { const r = el.getBoundingClientRect(); if (r.width && (r.right > W + 0.5 || r.left < -0.5)) bad.push(el.className || el.tagName); }
      return { sw: document.documentElement.scrollWidth, W, bad: bad.slice(0, 5) };
    });
    if (over.sw > over.W || over.bad.length) problems.push(`${name} ${style} ${theme} ${w}: débordement ${JSON.stringify(over)}`);
  };
  const go = (r) => page.evaluate((r) => window.__dmm.go(r), r);
  await shot('E2');
  await go('D1'); await page.locator('.carte-form .btn.principal').click(); await page.waitForSelector('.qr svg'); await shot('D2');
  for (const r of ['R1', 'D1', 'D3', 'A1', 'A2', 'A3', 'S1', 'J4']) { await go(r); await shot(r); }
  // Partie contre le robot
  await go('R1');
  await page.getByRole('button', { name: "C'est parti" }).click();
  await page.waitForSelector('.propositions .btn');
  await shot('J1');
  await page.fill('#mot-secret', 'BALLON');
  await page.getByRole('button', { name: 'Valider mon mot' }).click();
  await page.waitForSelector('.jeu', { timeout: 10000 });
  await page.waitForSelector('.touche.libre', { timeout: 10000 });
  await shot('J2-debut');
  for (const L of ['E', 'A', 'R', 'S']) { await page.waitForSelector(`.touche.libre[aria-label="${L}"]`, { timeout: 15000 }).catch(() => {}); const b = page.locator(`.touche.libre[aria-label="${L}"]`); if (await b.count()) await b.click(); await page.waitForTimeout(300); }
  await page.waitForSelector('.touche.libre', { timeout: 15000 }).catch(() => {});
  await shot('J2');
  await page.evaluate(() => { history.back(); });
  await page.waitForSelector('.voile');
  await shot('quitter');
  await page.getByRole('button', { name: 'Continuer' }).click();
  // Finir : proposer le mot secret du robot via abandon impossible ; on regarde la fin simulée par l'état.
  await page.evaluate(() => { const d = window.__dmm; const v = d.view; d.view = { ...v, phase: 'finished', end: { v: 1, t: 'end', winner: 'you', reason: 'found', yourWord: 'ballon', opponentWord: 'maison', yourMoves: 9, opponentMoves: 11, durationMs: 252000 } }; d.render(); });
  await shot('J3');
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/problemes.txt`, problems.join('\n') + '\n');
console.log(problems.length ? problems.join('\n') : 'aucun problème');
