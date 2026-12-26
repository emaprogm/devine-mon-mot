import fr from './i18n/fr.json';

export type TextKey = keyof typeof fr;

/** Texte de l'interface, avec ses paramètres {nom} remplacés. Un seul fichier de langue : le français. */
export function t(key: TextKey, params: Record<string, string | number> = {}): string {
  return fr[key].replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}
