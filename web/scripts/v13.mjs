// Vérifie la 1.3 dans un vrai navigateur : node scripts/v13.mjs  (aperçu sur 4173)
// Le Wiktionnaire est simulé (même forme de page que le vrai site, vérifiée le 27/12/2026).
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const URL = process.env.URL ?? 'http://127.0.0.1:4173/';
const ok = [], ko = [];
const check = (c, l) => (c ? ok : ko).push(l);
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const demandes = [];
await page.route('https://fr.wiktionary.org/**', (route) => {
  const mot = new globalThis.URL(route.request().url()).searchParams.get('page');
  demandes.push(mot);
  const html = `<div class="mw-content-ltr mw-parser-output"><div class="mw-heading mw-heading2"><h2 id="Français">Français</h2></div>
    <div class="mw-heading mw-heading3"><h3 id="Étymologie">Étymologie</h3></div><dl><dd>Du latin.</dd></dl>
    <div class="mw-heading mw-heading3"><h3 id="Nom_commun">Nom commun</h3></div><p>${mot}</p>
    <ol><li>Sens numéro un de ${mot}.<ul><li><span class="example"><q><bdi>Une phrase avec ${mot}.</bdi></q> <span class="sources">— (Auteur)</span></span></li></ul></li><li>Sens numéro deux.</li></ol>
    <div class="mw-heading mw-heading2"><h2 id="Anglais">Anglais</h2></div><ol><li>Ne doit pas apparaître.</li></ol></div>`;
  route.fulfill({ contentType: 'application/json', body: JSON.stringify({ parse: { text: html } }) });
});
await page.goto(URL);
await page.waitForSelector('.hero');
await page.getByRole('button', { name: 'Jouer contre le robot' }).click();
await page.fill('#prenom', 'Léa');
check(await page.locator('text=Essais limités').count() === 1, 'R1 : option « Essais limités »');
check(await page.locator('text=Voix des mensonges').count() === 1, 'R1 : option « Voix des mensonges » (avec les cœurs)');
await page.locator('text=Voix des mensonges').locator('..').locator('button, [role=switch], input').first().click();
check(await page.locator('#vm-titre').count() === 1, 'activer la voix des mensonges : avertissement affiché');
check(await page.locator('text=n’est pas dans la même pièce').count() === 1, 'l’avertissement parle de l’adversaire dans la même pièce');
await page.screenshot({ path: '../captures/v1.3/avertissement-voix.png' });
await page.getByRole('button', { name: 'Annuler' }).click();
check(await page.locator('#vm-titre').count() === 0, 'Annuler ferme l’avertissement, l’option reste coupée');
await page.getByRole('button', { name: "C'est parti" }).click();
await page.waitForSelector('.propositions .btn');
check(await page.locator('text=essais pour le mot').count() === 1, 'J1 : le résumé dit le nombre d’essais');
await page.fill('#mot-secret', 'maison');
await page.getByRole('button', { name: '📖 Voir le sens de ce mot' }).click();
await page.waitForSelector('text=Sens numéro un de maison.');
check(await page.locator('text=Ne doit pas apparaître').count() === 0, 'J1 : seule la section Français est gardée');
check(await page.locator('text=Exemple : « Une phrase avec maison. »').count() === 1, 'J1 : sens et exemple du mot avant de le choisir');
await page.screenshot({ path: '../captures/v1.3/J1-sens.png', fullPage: true });
await page.getByRole('button', { name: 'Valider' }).first().click().catch(async () => { await page.press('#mot-secret', 'Enter'); });
await page.waitForSelector('.jeu', { timeout: 15000 });
check(await page.locator('.compteur-essais').innerText().then((t) => /3 sur 3/.test(t)), 'J2 : « Essais pour le mot : 3 sur 3 »');
// Trois mots faux : le bouton Proposer se bloque.
let rates = 0;
for (let i = 0; i < 300 && rates < 3; i++) {
  const q = page.locator('.voile.question .btn');
  if (await q.count()) { await q.first().click().catch(() => {}); continue; }
  if (await page.locator('#mot-entier').isEnabled().catch(() => false) && await page.locator('.compteur-essais').count()) {
    await page.fill('#mot-entier', 'zzzzzz'.slice(0, 6));
    await page.press('#mot-entier', 'Enter');
    await page.waitForTimeout(300);
    rates = 3 - Number((await page.locator('.compteur-essais').innerText()).match(/(\d) sur/)?.[1] ?? 0);
    if (/Plus d’essai/.test(await page.locator('.compteur-essais').innerText())) rates = 3;
  }
  await page.waitForTimeout(200);
}
check(/Plus d’essai/.test(await page.locator('.compteur-essais').innerText()), 'J2 : après 3 mots faux, « Plus d’essai pour le mot »');
check(await page.getByRole('button', { name: 'Proposer' }).isDisabled(), 'J2 : bouton Proposer bloqué, les lettres restent jouables');
await page.screenshot({ path: '../captures/v1.3/J2-plus-d-essai.png' });
// On finit avec des lettres.
for (let i = 0; i < 400; i++) {
  if (await page.locator('text=Revanche').count()) break;
  const q = page.locator('.voile.question .btn');
  if (await q.count()) { await q.first().click().catch(() => {}); continue; }
  const free = page.locator('.touche.libre'), doute = page.locator('.touche.doute');
  if (await free.count()) await free.first().click().catch(() => {}); else if (await doute.count()) await doute.first().click().catch(() => {});
  await page.waitForTimeout(150);
}
check(await page.locator('text=Revanche').count() === 1, 'partie finie avec des lettres seulement');
await page.waitForSelector('.sens .sens-liste', { timeout: 10000 }).catch(() => {});
check(await page.locator('.sens').count() === 2, 'J3 : sens du mot de l’adversaire et de mon mot');
check(await page.locator('text=Source : Wiktionnaire').count() >= 1, 'J3 : source citée');
await page.screenshot({ path: '../captures/v1.3/J3-sens.png', fullPage: true });
check(!errors.length, `aucune erreur dans la page (${errors.join(' | ')})`);
await browser.close();
for (const l of ok) console.log('✓', l);
for (const l of ko) console.log('✗', l);
process.exit(ko.length ? 1 : 0);
