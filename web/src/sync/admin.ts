/**
 * Chiffres pour l'administrateur. Lecture seule ; ne lit jamais les fiches privées.
 * Coût : environ 5 lectures pour les compteurs, plus une par compte actif sur 30 jours
 * et une par partie en ligne des 7 derniers jours (500 au plus chacun).
 */
import { collection, getCountFromServer, getDocs, limit, orderBy, query, Timestamp, where, type Firestore } from 'firebase/firestore';
import type { GameDoc } from '../duel/logic.js';

export interface AdminStats {
  at: number;
  comptes: number;
  connectes: number;
  actifsJour: number;
  actifsSemaine: number;
  nouveauxSemaine: number;
  duelsEnCours: number;
  duelsEnAttente: number;
  duelsFinisSemaine: number;
  abandonsSemaine: number;
  dureeMoyenneMs: number | null;
  plateformes: Record<string, number>;
  versions: Record<string, number>;
  partiesJouees: number;
  erreurs: { at: number; message: string; version: string; platform: string }[];
  lectures: number;
}

const ago = (ms: number) => Timestamp.fromMillis(Date.now() - ms);
const MIN = 60_000, JOUR = 86_400_000;

export async function loadAdminStats(db: Firestore): Promise<AdminStats> {
  const users = collection(db, 'users');
  const count = async (q: ReturnType<typeof query>) => (await getCountFromServer(q)).data().count;
  const [comptes, connectes, actifsJour, actifsSemaine, nouveauxSemaine] = await Promise.all([
    count(query(users)),
    count(query(users, where('lastSeen', '>=', ago(3 * MIN)))),
    count(query(users, where('lastSeen', '>=', ago(JOUR)))),
    count(query(users, where('lastSeen', '>=', ago(7 * JOUR)))),
    count(query(users, where('createdAt', '>=', ago(7 * JOUR)))),
  ]);
  const actifs = await getDocs(query(users, where('lastSeen', '>=', ago(30 * JOUR)), limit(500)));
  const plateformes: Record<string, number> = {};
  const versions: Record<string, number> = {};
  let partiesJouees = 0;
  actifs.forEach((d) => {
    const u = d.data() as { platform?: string; version?: string; stats?: { parties?: number } };
    plateformes[u.platform ?? '?'] = (plateformes[u.platform ?? '?'] ?? 0) + 1;
    versions[u.version ?? '?'] = (versions[u.version ?? '?'] ?? 0) + 1;
    partiesJouees += u.stats?.parties ?? 0;
  });
  const games = await getDocs(query(collection(db, 'games'), where('updatedAt', '>=', Date.now() - 7 * JOUR), limit(500)));
  let duelsEnCours = 0, duelsEnAttente = 0, duelsFinisSemaine = 0, abandonsSemaine = 0, total = 0, nb = 0;
  games.forEach((d) => {
    const g = d.data() as GameDoc;
    const frais = g.updatedAt >= Date.now() - 10 * MIN;
    if (g.status === 'waiting' && frais) duelsEnAttente++;
    else if ((g.status === 'choosing' || g.status === 'playing') && frais) duelsEnCours++;
    else if (g.status === 'finished' && g.winner) {
      duelsFinisSemaine++;
      if (g.reason === 'left' || g.reason === 'forfeit') abandonsSemaine++;
      if (g.startedAt && g.endedAt && g.endedAt > g.startedAt) { total += g.endedAt - g.startedAt; nb++; }
    }
  });
  const errs = await getDocs(query(collection(db, 'erreurs'), orderBy('at', 'desc'), limit(10)));
  const erreurs = errs.docs.map((d) => {
    const e = d.data() as { at?: Timestamp; message?: string; version?: string; platform?: string };
    return { at: e.at?.toMillis?.() ?? 0, message: e.message ?? '', version: e.version ?? '?', platform: e.platform ?? '?' };
  });
  return {
    at: Date.now(), comptes, connectes, actifsJour, actifsSemaine, nouveauxSemaine, duelsEnCours, duelsEnAttente, duelsFinisSemaine, abandonsSemaine,
    dureeMoyenneMs: nb ? total / nb : null, plateformes, versions, partiesJouees, erreurs,
    lectures: 5 + actifs.size + games.size + errs.size,
  };
}
