/**
 * Compte et synchronisation (Firebase Auth + Firestore).
 * - Rien ne bloque l'écran : tout part en arrière-plan, Firestore garde les envois
 *   hors ligne et les renvoie au retour du réseau.
 * - Chaque compte a son tiroir sur l'appareil (Store.switchAccount) : deux comptes
 *   ne se mélangent jamais.
 * - Première connexion d'un compte sur l'appareil : copie de sécurité, puis les fiches
 *   de l'appareil (sans compte) sont ajoutées au compte ; la plus récente gagne.
 */
import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  connectAuthEmulator, createUserWithEmailAndPassword, getAuth, onAuthStateChanged, sendPasswordResetEmail,
  signInWithEmailAndPassword, signOut, type Auth, type User,
} from 'firebase/auth';
import {
  addDoc, collection, connectFirestoreEmulator, doc, getDoc, initializeFirestore, memoryLocalCache, onSnapshot,
  persistentLocalCache, persistentMultipleTabManager, serverTimestamp, setDoc, type Firestore, type Unsubscribe,
} from 'firebase/firestore';
import { stats, type Fiche, type Store } from '../data/store.js';
import type { SyncConfig } from '../sync-config.js';

export type SyncState = 'local' | 'connexion' | 'envoi' | 'synchronise' | 'hors-ligne' | 'erreur';
export const SYNC_TEXT: Record<SyncState, string> = {
  local: 'Sur cet appareil seulement',
  connexion: 'Connexion…',
  envoi: 'Envoi en cours…',
  synchronise: 'Synchronisé',
  'hors-ligne': 'Hors ligne : envoi au retour du réseau',
  erreur: 'Synchronisation en pause',
};

export interface CloudOptions { config: SyncConfig; emulator?: { auth: string; firestoreHost: string; firestorePort: number }; platform: string; version: string; memoryCache?: boolean }

export class Cloud {
  readonly app: FirebaseApp;
  readonly auth: Auth;
  readonly db: Firestore;
  user: User | null = null;
  state: SyncState = 'local';
  isAdmin = false;
  /** Message à afficher une fois (ex. : fusion faite à la première connexion). */
  info: string | null = null;
  private unsub: Unsubscribe | null = null;
  private unStore: (() => void) | null = null;
  private pushed = new Map<string, number>();
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private listeners = new Set<() => void>();
  private errorsSent = 0;
  private ready: Promise<void>;

  constructor(private readonly store: Store, private readonly o: CloudOptions) {
    // Nom fixe dans l'appli : la connexion est retenue d'un lancement à l'autre.
    // Nom au hasard seulement dans les tests (plusieurs « appareils » dans le même processus).
    this.app = initializeApp(o.config, o.memoryCache ? `dmm-${Math.random().toString(36).slice(2)}` : 'devine-mon-mot');
    this.auth = getAuth(this.app);
    this.db = initializeFirestore(this.app, {
      localCache: o.memoryCache ? memoryLocalCache() : persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
    if (o.emulator) {
      connectAuthEmulator(this.auth, o.emulator.auth, { disableWarnings: true });
      connectFirestoreEmulator(this.db, o.emulator.firestoreHost, o.emulator.firestorePort);
    }
    let resolveReady!: () => void;
    this.ready = new Promise((r) => (resolveReady = r));
    onAuthStateChanged(this.auth, (u) => { void this.onUser(u).finally(resolveReady); });
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => this.refreshState());
      window.addEventListener('offline', () => this.refreshState());
    }
  }

  whenReady(): Promise<void> { return this.ready; }
  onChange(l: () => void): () => void { this.listeners.add(l); return () => this.listeners.delete(l); }
  private emit(): void { for (const l of this.listeners) l(); }
  private setState(s: SyncState): void { if (s !== this.state) { this.state = s; this.emit(); } }
  private refreshState(): void {
    if (!this.user) return this.setState('local');
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return this.setState('hors-ligne');
  }

  // ---------- Compte ----------
  async signUp(email: string, password: string): Promise<void> { await createUserWithEmailAndPassword(this.auth, email.trim(), password); }
  async signIn(email: string, password: string): Promise<void> { await signInWithEmailAndPassword(this.auth, email.trim(), password); }
  async resetPassword(email: string): Promise<void> { await sendPasswordResetEmail(this.auth, email.trim()); }
  async signOut(): Promise<void> { await signOut(this.auth); }

  private async onUser(u: User | null): Promise<void> {
    this.stop();
    this.user = u;
    this.isAdmin = false;
    if (!u) { this.store.switchAccount('local'); this.setState('local'); return; }
    this.setState('connexion');
    const firstTime = !this.store.hasAccountData(u.uid);
    const localFiches = this.store.peek('local');
    this.store.switchAccount(u.uid);
    if (firstTime && localFiches.length && !this.store.note('local.ajoute')) {
      // Copie de sécurité des données de l'appareil, puis ajout au compte.
      this.store.backup('premiere-connexion');
      this.store.applyRemote(localFiches);
      this.store.note('local.ajoute', u.uid);
      this.info = 'Les parties et réglages de cet appareil ont été ajoutés à ton compte. Une copie de sécurité a été gardée.';
    }
    this.startSync(u.uid);
    void this.checkAdmin(u.uid);
    this.emit();
  }

  private async checkAdmin(uid: string): Promise<void> {
    try { this.isAdmin = (await getDoc(doc(this.db, 'admins', uid))).exists(); this.emit(); } catch { /* pas admin */ }
  }

  private startSync(uid: string): void {
    const col = collection(this.db, 'users', uid, 'fiches');
    this.unsub = onSnapshot(col, { includeMetadataChanges: true }, (snap) => {
      const remote: Fiche[] = [];
      snap.docChanges().forEach((c) => { if (c.type !== 'removed') remote.push(c.doc.data() as Fiche); });
      for (const f of remote) this.pushed.set(f.id, Math.max(this.pushed.get(f.id) ?? 0, f.updatedAt));
      if (remote.length && this.store.applyRemote(remote)) this.emit();
      this.push();
      const offline = (typeof navigator !== 'undefined' && navigator.onLine === false) || snap.metadata.fromCache;
      this.setState(snap.metadata.hasPendingWrites ? (offline ? 'hors-ligne' : 'envoi') : offline ? 'hors-ligne' : 'synchronise');
    }, () => this.setState('erreur'));
    this.unStore = this.store.onChange(() => this.push());
    void this.touchProfile(uid, true);
    this.heartbeat = setInterval(() => void this.touchProfile(uid, false), 60_000);
  }

  /** Envoie les fiches plus récentes que ce que le compte en ligne connaît déjà. */
  private push(): void {
    const u = this.user;
    if (!u || this.store.accountId !== u.uid) return;
    for (const f of this.store.all(true)) {
      if ((this.pushed.get(f.id) ?? -1) >= f.updatedAt) continue;
      this.pushed.set(f.id, f.updatedAt);
      setDoc(doc(this.db, 'users', u.uid, 'fiches', f.id), f).catch(() => { this.pushed.delete(f.id); this.setState('erreur'); });
    }
  }

  /** Fiche publique du compte : sert à l'administrateur (connectés, versions, plateformes). */
  private async touchProfile(uid: string, first: boolean): Promise<void> {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    const s = stats(this.store.parties());
    const data: Record<string, unknown> = {
      name: this.store.profil().name.slice(0, 20), lastSeen: serverTimestamp(), platform: this.o.platform, version: this.o.version,
      stats: { parties: s.played, victoires: s.wins, duels: this.store.parties().filter((p) => p.data.mode === 'duel').length },
    };
    const ref = doc(this.db, 'users', uid);
    try {
      if (first && !(await getDoc(ref)).exists()) data.createdAt = serverTimestamp();
      await setDoc(ref, data, { merge: true });
    } catch { /* hors ligne : ce n'est pas grave */ }
  }

  /** Signale un problème à l'administrateur (5 au plus par lancement). */
  report(message: string): void {
    const u = this.user;
    if (!u || this.errorsSent >= 5) return;
    this.errorsSent++;
    addDoc(collection(this.db, 'erreurs'), { uid: u.uid, message: message.slice(0, 500), version: this.o.version, platform: this.o.platform, at: serverTimestamp() }).catch(() => {});
  }

  stop(): void {
    this.unsub?.(); this.unsub = null;
    this.unStore?.(); this.unStore = null;
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.heartbeat = null;
    this.pushed.clear();
  }
}

/** Messages Firebase en français simple. */
export function authErrorText(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  const map: Record<string, string> = {
    'auth/invalid-email': 'Cette adresse e-mail n’est pas valide.',
    'auth/missing-password': 'Écris ton mot de passe.',
    'auth/weak-password': 'Le mot de passe doit avoir au moins 6 caractères.',
    'auth/email-already-in-use': 'Un compte existe déjà avec cette adresse. Choisis « J’ai déjà un compte ».',
    'auth/invalid-credential': 'Adresse ou mot de passe incorrect.',
    'auth/wrong-password': 'Adresse ou mot de passe incorrect.',
    'auth/user-not-found': 'Aucun compte avec cette adresse.',
    'auth/too-many-requests': 'Trop d’essais. Attends un peu avant de réessayer.',
    'auth/network-request-failed': 'Pas de connexion Internet. Réessaie quand le réseau revient.',
  };
  return map[code] ?? 'La connexion n’a pas marché. Réessaie plus tard.';
}
