import messages from './messages.fr.json' with { type: 'json' };

export type MessageKey = keyof typeof messages;

/** Texte français d'un message, avec ses paramètres {nom} remplacés. */
export function t(key: MessageKey, params: Record<string, string | number> = {}): string {
  return messages[key].replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}
