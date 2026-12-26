// Évaluation du design sur téléphones simulés : node scripts/eval-design.mjs (aperçu sur 4173)
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const URL = process.env.URL ?? 'http://127.0.0.1:4173/';
const OUT = process.env.OUT ?? '/tmp/claude-0/eval';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const rapport = [];
const phones = { petit: { ...devices['Galaxy S9+'], viewport: { width: 320, height: 640 } }, moyen: devices['Pixel 7'], grand: devices['Galaxy S24'] ?? devices['Pixel 7'] };
for (const [tel, dev] of Object.entries(phones)) for (const [style, theme] of [['papier', 'light'], ['papier', 'dark'], ['plat', 'dark']]) {
  const ctx = await browser.newContext({ ...dev });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(URL);
  await page.waitForSelector('.hero');
  await page.evaluate(([s, t]) => { const d = window.__dmm; d.store.setReglages({ style: s, theme: t, delai: 60, coeurs: true }); d.store.setProfil({ name: 'Léa', avatar: '🦊' }); d.render(); }, [style, theme]);
  const shot = async (name) => {
    await page.waitForTimeout(200);
    const m = await page.evaluate(() => {
      const W = window.innerWidth;
      const out = [];
      if (document.documentElement.scrollWidth > W + 1) out.push('débordement horizontal');
      // Textes coupés (…) ou cibles tactiles trop petites
      for (const el of document.querySelectorAll('button, a, [role=radio], input')) {
        const r = el.getBoundingClientRect();
        if (r.width && r.height && (r.height < 36 || r.width < 36) && el.offsetParent) out.push(`petite cible ${Math.round(r.width)}×${Math.round(r.height)} « ${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 20)} »`);
      }
      for (const el of document.querySelectorAll('*')) {
        const cs = getComputedStyle(el);
        if (cs.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1 && el.offsetParent) out.push(`texte coupé « ${el.textContent.trim().slice(0, 25)} »`);
      }
      return [...new Set(out)];
    });
    if (m.length) rapport.push(`${tel}/${style}-${theme}/${name} : ${m.join(' ; ')}`);
    await page.screenshot({ path: `${OUT}/${tel}-${style}-${theme}-${name}.png` });
  };
  await shot('E2');
  for (const r of ['R1', 'D1', 'D3', 'A1', 'A2', 'A2T', 'A2S', 'A2O', 'A2R', 'A2B', 'C1', 'S1', 'S2', 'A3']) { await page.evaluate((x) => window.__dmm.go(x), r); await shot(r); }
  await page.evaluate(() => window.__dmm.go('R1'));
  await page.getByRole('button', { name: "C'est parti" }).click();
  await page.waitForSelector('.propositions .btn');
  await shot('J1');
  await page.locator('.propositions .btn').first().click();
  await page.waitForSelector('.jeu');
  await page.evaluate(() => { const d = window.__dmm; const v = d.view; d.view = { ...v, phase: 'playing', yourTurn: true, waiting: null, question: null, coeurs: 2, myLies: 1,
    me: { revealed: [null, 'A', null, null, 'O', null], played: ['A', 'O', 'E', 'T'], moves: 4 }, them: { revealed: [null, null, null, null, null, null], played: ['S'], moves: 3 } }; d.render(); });
  await shot('J2');
  await page.evaluate(() => { const d = window.__dmm; d.view = { ...d.view, yourTurn: false, waiting: 'R' }; d.render(); });
  await shot('J2-attente');
  await page.evaluate(() => { const d = window.__dmm; const v = d.view; const L = v.myWord.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase()[1]; d.view = { ...v, waiting: null, question: { letter: L, coeurs: 1 } }; d.render(); });
  await shot('question');
  await page.evaluate(() => { const d = window.__dmm; const v = d.view; d.view = { ...v, question: null, phase: 'finished', lies: { yours: ['M'], theirs: [] },
    end: { v: 1, t: 'end', winner: 'you', reason: 'found', yourWord: v.myWord, opponentWord: 'ballon', yourMoves: 9, opponentMoves: 8, durationMs: 185000 } }; d.render(); });
  await shot('J3');
  if (errs.length) rapport.push(`${tel}/${style}-${theme} : erreurs ${errs.join(' | ')}`);
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${OUT}/rapport.txt`, rapport.join('\n'));
console.log(rapport.length ? rapport.join('\n') : 'aucun défaut détecté automatiquement');
