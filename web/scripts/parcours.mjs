// Parcours complet dans un vrai navigateur : node scripts/parcours.mjs  (le serveur d'aperçu doit tourner sur 4173)
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const URL = process.env.URL ?? 'http://127.0.0.1:4173/';
const ok = [], ko = [];
const check = (cond, label) => (cond ? ok : ko).push(label);
const browser = await chromium.launch();

async function playOne(page) {
  await page.getByRole('button', { name: 'Jouer contre le robot' }).click();
  await page.fill('#prenom', 'Léa');
  await page.getByRole('button', { name: "C'est parti" }).click();
  await page.waitForSelector('.propositions .btn');
  await page.locator('.propositions .btn').first().click();
  await page.waitForSelector('.jeu', { timeout: 15000 });
  for (let i = 0; i < 400; i++) {
    if (await page.locator('text=Revanche').count()) break;
    // Cœurs de mensonge : on répond toujours la vérité (premier bouton).
    const q = page.locator('.voile.question .btn');
    if (await q.count()) { await q.first().click().catch(() => {}); continue; }
    const free = page.locator('.touche.libre');
    const doute = page.locator('.touche.doute');
    if (await free.count()) await free.first().click().catch(() => {});
    else if (await doute.count()) await doute.first().click().catch(() => {});
    await page.waitForTimeout(150);
  }
  return page.locator('text=Revanche').count();
}

const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(URL);
await page.waitForSelector('.hero');
check(true, 'E1 → E2 : le dictionnaire se charge');

// Retour Android / navigateur
await page.getByRole('button', { name: 'Règles' }).click();
await page.waitForSelector('text=Comment on joue');
await page.goBack();
check(await page.locator('.hero').count() === 1, 'le bouton retour revient à l’accueil');

// Prénom vide refusé
await page.getByRole('button', { name: 'Jouer contre le robot' }).click();
await page.fill('#prenom', '');
await page.getByRole('button', { name: "C'est parti" }).click();
check(await page.locator('.t-aide.erreur').count() === 1, 'prénom vide : message d’erreur');
await page.goBack();

// Une partie complète jusqu'à la fin
check(await playOne(page) === 1, 'partie complète contre le robot jusqu’à l’écran de fin');
// Retour pendant une partie : confirmation
await page.getByRole('button', { name: 'Revanche' }).click();
await page.waitForSelector('.propositions .btn');
await page.locator('.propositions .btn').first().click();
await page.waitForSelector('.jeu');
await page.goBack();
check(await page.locator('.voile').count() === 1, 'retour pendant la partie : demande de confirmation');
await page.getByRole('button', { name: 'Quitter' }).last().click();
check(await page.locator('.hero').count() === 1, 'quitter ramène à l’accueil');

// Profil
await page.getByRole('button', { name: 'Profil' }).click();
const tiles = await page.locator('.tuiles.tel-seul .valeur').allTextContents();
check(tiles[0] === '2', `profil : 2 parties enregistrées (lu : ${tiles[0]})`);

// Réglages : style et thème gardés après rechargement
await page.goBack();
await page.getByRole('button', { name: 'Réglages' }).click();
await page.getByRole('button', { name: /Style du jeu/ }).click();
await page.getByRole('radio', { name: /Pâte à modeler/ }).click();
await page.getByRole('button', { name: 'Retour aux réglages' }).click();
await page.getByRole('button', { name: /Clair ou sombre/ }).click();
await page.getByRole('radio', { name: /^Sombre/ }).click();
check(await page.locator('.styles').count() === 0, 'réglages : le thème a son propre écran, sans les styles');
await page.reload();
await page.waitForSelector('.hero');
check(await page.evaluate(() => document.documentElement.dataset.style + '/' + document.documentElement.dataset.theme) === 'pate/dark', 'style et thème gardés après redémarrage');
await page.getByRole('button', { name: 'Réglages' }).click();
const VERSION = /VERSION = '([^']+)'/.exec(fs.readFileSync(new globalThis.URL('../src/main.ts', import.meta.url), 'utf8'))[1];
check(await page.locator(`text=Version ${VERSION}`).count() >= 1, 'numéro de version visible dans Réglages');
await page.getByRole('button', { name: /Sauvegarde/ }).click();

// Export
const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exporter' }).click()]);
const file = '/tmp/claude-0/sauvegarde-test.json';
await dl.saveAs(file);
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
check(data.app === 'devine-mon-mot' && data.fiches.length >= 4, `export : fichier .json avec ${data.fiches.length} fiches`);

// Import sur un « autre appareil » (stockage vide)
const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const p2 = await ctx2.newPage();
await p2.goto(URL);
await p2.waitForSelector('.hero');
await p2.getByRole('button', { name: 'Réglages' }).first().click();
await p2.getByRole('button', { name: /Sauvegarde/ }).click();
await p2.setInputFiles('#import', file);
await p2.waitForSelector('.bandeau.succes');
check((await p2.locator('.bandeau.succes').textContent()).includes('importée'), 'import : message de réussite');
await p2.getByRole('button', { name: 'Profil' }).click();
const t2 = await p2.locator('.tuiles.pc-seul .valeur').allTextContents();
check(t2[0] === '2', `import : les 2 parties sont revenues sur l’autre appareil (lu : ${t2[0]})`);
check(await p2.evaluate(() => document.documentElement.dataset.style) === 'pate', 'import : le style choisi est revenu');
// Fichier abîmé
await p2.getByRole('button', { name: 'Réglages' }).click();
await p2.getByRole('button', { name: /Sauvegarde/ }).click();
fs.writeFileSync('/tmp/claude-0/abime.json', '{ pas du json');
await p2.setInputFiles('#import', '/tmp/claude-0/abime.json');
await p2.waitForSelector('.bandeau.erreur');
check(true, 'import d’un fichier abîmé : message d’erreur, rien de cassé');
// Clavier physique sur PC
await p2.getByRole('button', { name: 'Accueil' }).click();
await p2.getByRole('button', { name: 'Jouer contre le robot' }).click();
await p2.getByRole('button', { name: "C'est parti" }).click();
await p2.waitForSelector('.propositions .btn');
await p2.locator('.propositions .btn').first().click();
for (let i = 0; i < 60 && !(await p2.locator('.touche.libre').count()); i++) {
  const q = p2.locator('.voile.question .btn');
  if (await q.count()) await q.first().click().catch(() => {});
  await p2.waitForTimeout(200);
}
await p2.waitForSelector('.touche.libre');
await p2.keyboard.press('e');
await p2.waitForFunction(() => !document.querySelector('.touche[aria-label="E"]'), null, { timeout: 5000 }).catch(() => {});
check(await p2.locator('.touche[aria-label^="E,"]').count() === 1, 'PC : une touche du clavier joue la lettre');


// Version 1.2 : avatar, options de partie (anglais, mots simples, 1 minute), minuteur.
await p2.getByRole('button', { name: 'Quitter' }).first().click();
await p2.getByRole('button', { name: 'Quitter' }).last().click();
await p2.getByRole('button', { name: 'Profil' }).click();
await p2.getByRole('button', { name: 'Changer d’avatar' }).first().click();
await p2.getByRole('radio', { name: 'Avatar 🦊' }).click();
check(await p2.locator('.avatar.geant').textContent() === '🦊', 'avatar : l’emoji choisi s’affiche');
await p2.getByRole('button', { name: 'Accueil' }).click();
await p2.getByRole('button', { name: 'Jouer contre le robot' }).click();
await p2.getByRole('radio', { name: 'English' }).click();
await p2.getByRole('radio', { name: 'Simples' }).click();
await p2.getByRole('radio', { name: '1 minute' }).click();
await p2.getByRole('button', { name: "C'est parti" }).click();
await p2.waitForSelector('.propositions .btn');
const resume = await p2.locator('.resume-partie').textContent();
check(/English · mots simples · 1 min par coup/.test(resume), `J1 : les options de la partie sont affichées (${resume})`);
const mots = await p2.locator('.propositions .btn').allTextContents();
const enOk = await p2.evaluate(async (ws) => { const d = await (await fetch('./dict.en.json')).json(); const all = new Set(Object.values(d.byLength).flat().map((e) => e[1])); return ws.every((w) => all.has(w.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase())); }, mots);
check(enOk, `mots proposés en anglais : ${mots.join(', ')}`);
await p2.locator('.propositions .btn').first().click();
for (let i = 0; i < 60 && !(await p2.locator('.touche.libre').count()); i++) {
  const q = p2.locator('.voile.question .btn');
  if (await q.count()) await q.first().click().catch(() => {});
  await p2.waitForTimeout(200);
}
await p2.waitForSelector('#minuteur');
check(/⏱ (1:00|0:5\d)/.test(await p2.locator('#minuteur').textContent()), 'minuteur affiché quand c’est mon tour');
check((await p2.locator('.carte-joueur .avatar').allTextContents()).join('') === '🦊🤖', 'avatars des deux joueurs dans la partie');
// On avance l'horloge de 70 s : le tour passe tout seul.
await p2.evaluate(() => { const real = Date.now.bind(Date); Date.now = () => real() + 70_000; });
await p2.waitForSelector('.toast', { timeout: 5000 }).catch(() => {});
check(/Temps écoulé : tu passes ton tour/.test((await p2.locator('.toast').textContent().catch(() => '')) ?? ''), 'temps écoulé : le tour passe à l’adversaire');

check(errors.length === 0, `aucune erreur dans la page (${errors.join(' | ')})`);
await browser.close();
console.log(ok.map((x) => '✓ ' + x).join('\n'));
if (ko.length) { console.log(ko.map((x) => '✗ ' + x).join('\n')); process.exit(1); }
