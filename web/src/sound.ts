/** Petits sons générés sur place (aucun fichier à télécharger). */
let ctx: AudioContext | null = null;

export type SoundName = 'found' | 'missed' | 'win' | 'lose';

const NOTES: Record<SoundName, number[]> = {
  found: [660, 880],
  missed: [220],
  win: [523, 659, 784],
  lose: [330, 262],
};

export function play(name: SoundName, enabled: boolean): void {
  if (!enabled || typeof AudioContext === 'undefined') return;
  try {
    ctx ??= new AudioContext();
    const start = ctx.currentTime;
    NOTES[name].forEach((freq, i) => {
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.08, start + i * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, start + i * 0.12 + 0.15);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start + i * 0.12);
      osc.stop(start + i * 0.12 + 0.16);
    });
  } catch {
    // Le son est un plus : on ignore les navigateurs qui le refusent.
  }
}
