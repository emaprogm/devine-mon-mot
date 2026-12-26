// Fabrique l'icône de l'appli (1024 × 1024) à partir du logo de la maquette : node scripts/icone.mjs <sortie.png>
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const fonts = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'fonts');
const out = process.argv[2];
const S = 1024;
const FONT = fs.readdirSync(fonts).find((f) => /poppins.*700/.test(f));
const html = `<!doctype html><html><head><style>
@font-face { font-family: Poppins; font-weight: 700; src: url("data:font/woff2;base64,${fs.readFileSync(path.join(fonts, FONT)).toString('base64')}"); }
html,body { margin:0; background: transparent; }
.logo { width:${S}px; height:${S}px; box-sizing:border-box; border-radius:${S * 9 / 40}px; background:#1f2430; display:grid; grid-template-columns:1fr 1fr;
  gap:${S * 2.5 / 40}px; padding:${S * 5 / 40}px; }
.logo span { background:#faf7f2; color:#1f2430; border-radius:${S * 3 / 40}px; font-family:Poppins; font-weight:700; font-size:${S * 10 / 40}px; display:grid; place-items:center; line-height:1; }
.logo span:last-child { background:#c2410c; color:#fff; }
</style></head><body><div class="logo"><span>M</span><span>O</span><span>T</span><span>?</span></div></body></html>`;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: S, height: S } });
await p.setContent(html);
await p.evaluate(() => document.fonts.ready);
const ok = await p.evaluate(() => document.fonts.check('700 100px Poppins'));
if (!ok) throw new Error('police Poppins non chargée');
await p.locator('.logo').screenshot({ path: out, omitBackground: true });
await b.close();
console.log('icône écrite :', out);
