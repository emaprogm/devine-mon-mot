import { MAX_MESSAGES_PER_SECOND } from './protocol.js';

/**
 * Limite le nombre de messages par connexion sur une fenêtre glissante d'une seconde.
 * `allow()` renvoie false quand la limite est dépassée : le message doit être ignoré.
 */
export class RateLimiter {
  private readonly stamps: number[] = [];

  constructor(
    private readonly limit = MAX_MESSAGES_PER_SECOND,
    private readonly windowMs = 1000,
  ) {}

  allow(now: number = Date.now()): boolean {
    while (this.stamps.length > 0 && now - (this.stamps[0] as number) >= this.windowMs) {
      this.stamps.shift();
    }
    if (this.stamps.length >= this.limit) return false;
    this.stamps.push(now);
    return true;
  }
}
