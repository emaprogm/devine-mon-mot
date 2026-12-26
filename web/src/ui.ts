/**
 * Composants de la maquette Figma, codés une seule fois avec leurs variantes et états.
 * Le texte passe toujours par textContent (fonction h) : un nom saisi par l'autre
 * joueur ne peut jamais être lu comme du HTML.
 */
import QRCode from 'qrcode';
import { h } from './dom.js';
import type { StyleName } from './data/store.js';

type Fn = () => void;

export const logo = (big = false) =>
  h('div', { class: big ? 'logo l96' : 'logo', 'aria-hidden': 'true' }, ...['M', 'O', 'T', '?'].map((c) => h('span', {}, c)));

/** case_mot : Etat = lettre | vide, Taille = L | S. */
export function cases(letters: (string | null)[], size: 'L' | 'S' = 'L', extra = '', label?: string) {
  const row = h('div', { class: `cases ${size} ${extra}`, role: 'img', 'aria-label': label ?? letters.map((l) => l ?? 'vide').join(', ') });
  for (const l of letters) row.append(h('div', { class: l ? 'case lettre' : 'case vide' }, l ? h('b', {}, l) : null));
  return row;
}

/** touche_lettre : libre | trouvée | ratée | désactivée. */
export function touche(letter: string, state: 'libre' | 'trouvee' | 'ratee' | 'desactivee' | 'doute', onClick?: Fn) {
  const label = state === 'trouvee' ? `${letter}, trouvée` : state === 'ratee' ? `${letter}, ratée` : state === 'doute' ? `${letter}, ratée : la redemander` : letter;
  const active = state === 'libre' || state === 'doute';
  return h('button', {
    class: `touche ${state === 'doute' ? 'ratee doute' : state}`, type: 'button', 'aria-label': label, disabled: !active,
    onclick: active && onClick ? onClick : undefined,
  }, h('span', {}, letter), state === 'trouvee' ? h('small', { 'aria-hidden': 'true' }, '✓') : state === 'ratee' ? h('small', { 'aria-hidden': 'true' }, '✗') : state === 'doute' ? h('small', { 'aria-hidden': 'true' }, '?') : null);
}

/** btn : principal | secondaire | discret ; normal | appuyé (CSS :active) | désactivé. */
export function btn(type: 'principal' | 'secondaire' | 'discret', text: string, onClick?: Fn, o: { plein?: boolean; disabled?: boolean; extra?: string } = {}) {
  return h('button', { class: `btn ${type}${o.plein ? ' plein' : ''}${o.extra ? ' ' + o.extra : ''}`, type: 'button', disabled: o.disabled, onclick: onClick }, text);
}

/** champ_texte avec son libellé et son aide : vide | rempli | erreur. */
export function champ(o: { label: string; value?: string; placeholder?: string; help?: string | null; error?: string | null; max?: number; id: string; onInput?: (v: string) => void; onEnter?: Fn; upper?: boolean; hideLabel?: boolean }) {
  const input = h('input', {
    class: o.error ? 'champ erreur' : 'champ', id: o.id, value: o.value ?? '', placeholder: o.placeholder ?? '', maxlength: o.max ?? 40,
    autocomplete: 'off', autocapitalize: o.upper ? 'characters' : 'words', spellcheck: 'false', 'aria-invalid': o.error ? 'true' : null,
    'aria-describedby': o.error || o.help ? `${o.id}-aide` : null,
  });
  input.addEventListener('input', () => o.onInput?.(input.value));
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); o.onEnter?.(); } });
  const g = h('div', { class: 'groupe' }, h('label', { class: o.hideLabel ? 'sr-only' : 't-libelle', for: o.id }, o.label), input);
  if (o.error || o.help) g.append(h('p', { class: o.error ? 't-aide erreur' : 't-aide', id: `${o.id}-aide` }, o.error ?? o.help ?? ''));
  return { el: g, input };
}

/** carte_joueur : Actif = oui | non. */
export const carteJoueur = (name: string, moves: number, actif: boolean, avatar?: string) =>
  h('div', { class: actif ? 'carte-joueur actif' : 'carte-joueur' },
    actif ? h('span', { class: 'point', 'aria-label': 'à son tour' }, '●') : null,
    avatar !== undefined ? avatarEl(avatar, name, 'mini') : null,
    h('span', { class: 'nom' }, name), h('span', { class: 'coups' }, `${moves} ${moves > 1 ? 'coups' : 'coup'}`));

const ICONES = { succes: '✓', erreur: '✗', alerte: '⟳', info: 'i' } as const;
/** bandeau : succès | erreur | alerte | info. */
export const bandeau = (type: keyof typeof ICONES, message: string) =>
  h('div', { class: `bandeau ${type}`, role: type === 'erreur' || type === 'alerte' ? 'alert' : 'status' },
    h('span', { class: 'icone', 'aria-hidden': 'true' }, ICONES[type]), h('span', {}, message));

/** option_choix : un groupe de boutons radio (normal | sélectionné). */
export function options<T extends string | number>(label: string, list: { value: T; text: string }[], selected: T, onPick: (v: T) => void) {
  const row = h('div', { class: 'options', role: 'radiogroup', 'aria-label': label });
  for (const o of list) {
    const on = o.value === selected;
    row.append(h('button', { class: 'option', type: 'button', role: 'radio', 'aria-checked': on ? 'true' : 'false', onclick: () => onPick(o.value) },
      h('span', { class: 'marque', 'aria-hidden': 'true' }, '✓'), h('span', {}, o.text)));
  }
  return h('div', { class: 'groupe' }, h('p', { class: 't-libelle' }, label), row);
}

/** interrupteur : Actif = oui | non, avec son libellé. */
export const reglage = (label: string, on: boolean, onToggle: (v: boolean) => void, textes: [string, string] = ['Activés', 'Désactivés']) =>
  h('div', { class: 'reglage' }, h('span', { class: 'nom', id: `rg-${label}` }, label), h('span', { class: 'etat', 'aria-hidden': 'true' }, on ? textes[0] : textes[1]),
    h('button', { class: 'inter', type: 'button', role: 'switch', 'aria-checked': on ? 'true' : 'false', 'aria-labelledby': `rg-${label}`, onclick: () => onToggle(!on) },
      h('i', { 'aria-hidden': 'true' }, on ? '✓' : '')));

export const NOMS_STYLES: Record<StyleName, string> = { papier: 'Papier et encre', bois: 'Imprimerie, bois', plat: 'Plat minimaliste', pate: 'Pâte à modeler' };
/** carte_style : affichée dans son propre style (clair ou sombre selon le thème actuel). */
export const carteStyle = (s: StyleName, chosen: boolean, theme: 'light' | 'dark', onPick: Fn) =>
  h('button', { class: 'carte-style', type: 'button', role: 'radio', 'aria-checked': chosen ? 'true' : 'false', 'data-style': s, 'data-theme': theme, onclick: onPick },
    cases(['M', 'O', 'T'], 'S', '', 'aperçu'), h('span', { class: 'nom' }, NOMS_STYLES[s]), h('span', { class: 'choisi' }, '✓ Choisi'));

export const tuile = (valeur: string, libelle: string) => h('div', { class: 'tuile' }, h('span', { class: 'valeur' }, valeur), h('span', { class: 'libelle' }, libelle));

export function chargement(petit = false) {
  const d = h('div', { class: petit ? 'chargement petit' : 'chargement', role: 'presentation' });
  d.innerHTML = '<svg viewBox="0 0 40 40" width="100%" height="100%" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="none" stroke="var(--couleur-border)" stroke-width="4"/><path d="M20 2 A18 18 0 0 1 38 20" fill="none" stroke="var(--couleur-accent)" stroke-width="4" stroke-linecap="round"/></svg>';
  return d;
}

/** QR code du code de partie (lettres A à Z seulement : rien d'autre n'entre dans le SVG). */
export function qr(code: string) {
  const d = h('div', { class: 'qr', role: 'img', 'aria-label': `QR code du code ${code}` });
  const safe = code.replace(/[^A-Z]/g, '');
  if (!safe) return d;
  void QRCode.toString(safe, { type: 'svg', margin: 1, color: { dark: '#1f2430', light: '#ffffff' } }).then((svg) => { d.innerHTML = svg; });
  return d;
}

/** En-tête téléphone (entete) : logo, titre, bouton à droite. */
export const entete = (title: string, back: { text: string; onClick: Fn } | null) =>
  h('header', { class: 'entete' }, logo(), h('h1', { class: 't-titre' }, title), back ? btn('secondaire', back.text, back.onClick) : null);

/** En-tête PC : logo, titre, navigation (bouton du lieu actuel en « secondaire »), ou un seul bouton. */
export function entetePc(nav: { text: string; active: boolean; onClick: Fn }[] | null, single?: { text: string; onClick: Fn }) {
  const hd = h('header', { class: 'entete-pc' }, logo(), h('p', { class: 't-titre' }, 'Devine mon mot'));
  if (single) hd.append(btn('secondaire', single.text, single.onClick));
  else if (nav) {
    const n = h('nav', { 'aria-label': 'Menu', class: 'ligne' });
    for (const x of nav) n.append(btn(x.active ? 'secondaire' : 'discret', x.text, x.onClick, {}));
    hd.append(n);
  }
  return hd;
}

/** Avatar rond : photo, emoji, ou initiale du prénom. */
export function avatarEl(avatar: string | undefined, name: string, taille: 'mini' | 'moyen' | 'grand' | 'geant' = 'grand'): HTMLElement {
  const cls = `avatar ${taille}`;
  if (avatar?.startsWith('data:image/')) return h('div', { class: `${cls} photo`, 'aria-hidden': 'true' }, h('img', { src: avatar, alt: '' }));
  if (avatar) return h('div', { class: `${cls} emoji`, 'aria-hidden': 'true' }, avatar);
  return h('div', { class: cls, 'aria-hidden': 'true' }, (name.trim()[0] ?? '?').toUpperCase());
}

/** Ligne de menu des réglages : un sujet par écran. */
export const ligneMenu = (icone: string, titre: string, detail: string, onClick: Fn) =>
  h('button', { class: 'ligne-menu', type: 'button', onclick: onClick },
    h('span', { class: 'icone', 'aria-hidden': 'true' }, icone),
    h('span', { class: 'textes' }, h('span', { class: 'titre' }, titre), h('span', { class: 'detail' }, detail)),
    h('span', { class: 'fleche', 'aria-hidden': 'true' }, '›'));
