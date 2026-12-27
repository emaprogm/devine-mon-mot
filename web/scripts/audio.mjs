// Vérifie la musique de fond et la voix (pont Android simulé) : node scripts/audio.mjs  (aperçu sur 4173)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const URL = process.env.URL ?? 'http://127.0.0.1:4173/';
const browser = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await page.addInitScript(() => {
  // Comme dans l'appli Android : pas de speechSynthesis, mais le pont VoixAndroid.
  delete window.speechSynthesis;
  window.__dit = [];
  window.VoixAndroid = { pret: () => true, dire: (t, c) => window.__dit.push(t), taire: () => window.__dit.push('[silence]') };
  window.__osc = [];
  // Mesure du niveau réel envoyé au haut-parleur (crête, en dB ; 0 dB = le maximum).
  window.__crete = -Infinity;
  const conn = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (dest, ...rest) {
    if (dest instanceof AudioDestinationNode && !this.__mesure) {
      this.__mesure = true;
      const an = this.context.createAnalyser(); an.fftSize = 2048; conn.call(this, an);
      const buf = new Float32Array(2048);
      setInterval(() => { an.getFloatTimeDomainData(buf); let m = 0; for (const x of buf) m = Math.max(m, Math.abs(x)); if (m > 0) window.__crete = Math.max(window.__crete, 20 * Math.log10(m)); }, 20);
    }
    return conn.call(this, dest, ...rest);
  };
  const orig = AudioContext.prototype.createOscillator;
  AudioContext.prototype.createOscillator = function () { const o = orig.call(this); window.__osc.push({ t: performance.now(), state: this.state }); return o; };
});
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(URL);
await page.waitForSelector('.hero');
// Clics seuls (pas de musique hors partie) : on ouvre les Règles et on revient, 3 fois.
await page.evaluate(() => { window.__crete = -Infinity; });
for (let i = 0; i < 3; i++) { await page.getByRole('button', { name: 'Règles' }).click(); await page.waitForTimeout(200); await page.goBack(); await page.waitForSelector('.hero'); }
await page.waitForTimeout(300);
const creteClic = await page.evaluate(() => window.__crete);
await page.getByRole('button', { name: 'Jouer contre le robot' }).click();
await page.fill('#prenom', 'Léa');
await page.getByRole('button', { name: "C'est parti" }).click();
await page.waitForSelector('.propositions .btn');
await page.locator('.propositions .btn').first().click();
await page.waitForSelector('.jeu', { timeout: 15000 });
const avant = await page.evaluate(() => window.__osc.length);
await page.evaluate(() => { window.__crete = -Infinity; });
await page.waitForTimeout(3000); // aucun clic : seule la musique peut créer des notes
const r = await page.evaluate(() => ({ n: window.__osc.length, etats: [...new Set(window.__osc.map((o) => o.state))], crete: window.__crete }));
for (let i = 0; i < 20; i++) {
  const q = page.locator('.voile.question .btn');
  if (await q.count()) await q.first().click().catch(() => {});
  else if (await page.locator('.touche.libre').count()) await page.locator('.touche.libre').first().click().catch(() => {});
  await page.waitForTimeout(300);
}
const dit = await page.evaluate(() => window.__dit);
console.log('notes de musique en 3 s sans toucher :', r.n - avant, 'état audio :', r.etats.join(','));
console.log('niveau de la musique (crête) :', r.crete.toFixed(1), 'dB ; niveau des clics :', creteClic.toFixed(1), 'dB');
console.log('phrases dites :', JSON.stringify(dit, null, 1));
console.log('erreurs :', errors.length ? errors : 'aucune');
await browser.close();
const ok = r.crete > -12 && creteClic > -12 && r.n - avant > 5 && dit.some((d) => d.startsWith('À toi de jouer')) && !errors.length;
console.log(ok ? 'OK' : 'ÉCHEC');
process.exit(ok ? 0 : 1);
