/**
 * Sens des mots, lu dans le Wiktionnaire en français (fr.wiktionary.org, textes sous licence CC BY-SA).
 * Il faut Internet ; sans réponse, l'écran propose simplement de réessayer.
 * Les mots anglais et espagnols sont aussi expliqués en français (sections « Anglais », « Espagnol »).
 */
export interface Sens { nature: string; definitions: string[]; exemple: string | null }
export interface Fiche { mot: string; sens: Sens[]; source: string }

const SECTION: Record<string, string> = { fr: 'Français', 'fr-pur': 'Français', en: 'Anglais', es: 'Espagnol' };
const NATURES_IGNOREES = /étymologie|prononciation|voir aussi|traductions|références|anagrammes|dérivés|apparentés|synonymes|antonymes|variantes|hyponymes|hyperonymes|vocabulaire|homophones|paronymes|forme|attestations|notes|holonymes|méronymes|proverbes|composés|gentilés|abréviations|quasi-synonymes|troponymes|phrases|diminutifs|augmentatifs/i;

const propre = (s: string) => s.replace(/\[modifier[^\]]*\]/g, '').replace(/\s+/g, ' ').replace(/\s+([,.;:)])/g, '$1').trim();

/** Lit la page HTML d'un mot du Wiktionnaire et garde les sens de la langue voulue. */
export function lireFiche(html: string, mot: string, langue: string): Fiche | null {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const id = SECTION[langue] ?? 'Français';
  const ancre = doc.getElementById(id);
  if (!ancre) return null;
  const h2 = ancre.closest('h2') ?? ancre;
  // Nouvelle mise en page : le titre est dans un bloc « mw-heading » ; ancienne : le titre seul.
  let el: Element | null = h2.parentElement?.classList.contains('mw-heading') ? h2.parentElement : h2;
  const sens: Sens[] = [];
  let nature = '';
  let courant: Sens | null = null;
  for (el = el?.nextElementSibling ?? null; el && sens.length < 3; el = el.nextElementSibling) {
    const titre = el.matches('h2, .mw-heading2') ? 2 : el.matches('h3, h4, .mw-heading3, .mw-heading4') ? 3 : 0;
    if (titre === 2) break;
    if (titre === 3) {
      const t = propre((el.querySelector('h3, h4') ?? el).textContent ?? '').replace(/\s*\d+$/, '');
      nature = NATURES_IGNOREES.test(t) ? '' : t;
      courant = null;
      continue;
    }
    if (!nature || el.tagName !== 'OL') continue;
    for (const li of Array.from(el.children)) {
      if (li.tagName !== 'LI') continue;
      const copie = li.cloneNode(true) as HTMLElement;
      copie.querySelectorAll('ul, ol, dl, sup, .reference, style, script').forEach((x) => x.remove());
      const def = propre(copie.textContent ?? '');
      if (!def) continue;
      courant ??= { nature, definitions: [], exemple: null };
      if (!sens.includes(courant)) sens.push(courant);
      if (courant.definitions.length < 3) courant.definitions.push(def);
      if (!courant.exemple) {
        const ex = li.querySelector(':scope > ul .example q, :scope > ul .example bdi, :scope > ul .example, :scope > ul > li');
        const txt = ex ? propre(ex.textContent ?? '').replace(/\s+—\s*\(.*$/, '') : '';
        if (txt && txt.length < 220 && !/exemple d.utilisation manquant/i.test(txt)) courant.exemple = txt;
      }
    }
  }
  if (!sens.length) return null;
  return { mot, sens, source: `https://fr.wiktionary.org/wiki/${encodeURIComponent(mot)}` };
}

type Etat = { etat: 'attente' } | { etat: 'ok'; fiche: Fiche } | { etat: 'absent' } | { etat: 'erreur' };
const cache = new Map<string, Etat>();
const enCours = new Map<string, Promise<Etat>>();

async function chercher(mot: string, langue: string): Promise<Etat> {
  const titres = [mot.toLowerCase(), mot.charAt(0).toUpperCase() + mot.slice(1).toLowerCase()];
  try {
    for (const titre of titres) {
      const url = `https://fr.wiktionary.org/w/api.php?action=parse&format=json&formatversion=2&prop=text&redirects=1&origin=*&page=${encodeURIComponent(titre)}`;
      const ctrl = new AbortController();
      const minuterie = setTimeout(() => ctrl.abort(), 8000);
      const r = await fetch(url, { signal: ctrl.signal }).finally(() => clearTimeout(minuterie));
      if (!r.ok) return { etat: 'erreur' };
      const j = (await r.json()) as { parse?: { text?: string }; error?: unknown };
      if (!j.parse?.text) continue;
      const fiche = lireFiche(j.parse.text, titre, langue);
      if (fiche) return { etat: 'ok', fiche };
    }
    return { etat: 'absent' };
  } catch {
    return { etat: 'erreur' };
  }
}

/** Sens d'un mot (mis en cache) ; `pret` est appelé quand la réponse arrive. */
export function sensDe(mot: string, langue: string, pret: () => void): Etat {
  const cle = `${langue}:${mot.toLowerCase()}`;
  const connu = cache.get(cle);
  if (connu) return connu;
  if (!enCours.has(cle)) {
    const p = chercher(mot, langue).then((e) => { cache.set(cle, e); enCours.delete(cle); pret(); return e; });
    enCours.set(cle, p);
  } else void enCours.get(cle)!.then(() => pret());
  return { etat: 'attente' };
}

/** Oublie une réponse ratée pour pouvoir réessayer. */
export function oublierSens(mot: string, langue: string): void { cache.delete(`${langue}:${mot.toLowerCase()}`); }
