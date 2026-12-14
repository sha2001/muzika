// Petit synthé façon piano avec la Web Audio API.
let audio: AudioContext | null = null;

/** Joue une note ; `delay` (en secondes) permet d'enchaîner plusieurs notes. */
export function playMidi(midi: number, duration = 1.2, delay = 0): void {
  audio ??= new AudioContext();
  if (audio.state === 'suspended') void audio.resume();

  const now = audio.currentTime + delay;
  const frequency = 440 * 2 ** ((midi - 69) / 12);
  const output = audio.createGain();
  output.gain.setValueAtTime(0.0001, now);
  output.gain.exponentialRampToValueAtTime(0.3, now + 0.01);
  output.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  output.connect(audio.destination);

  // Fondamentale + quelques harmoniques qui s'éteignent plus vite.
  [[1, 1], [2, 0.35], [3, 0.12], [4, 0.06]].forEach(([harmonic, level]) => {
    const osc = audio!.createOscillator();
    const gain = audio!.createGain();
    osc.type = harmonic === 1 ? 'triangle' : 'sine';
    osc.frequency.value = frequency * harmonic;
    gain.gain.setValueAtTime(level, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration / harmonic);
    osc.connect(gain).connect(output);
    osc.start(now);
    osc.stop(now + duration);
  });
}

/** Contexte audio partagé, créé au premier besoin (après un geste de l'utilisateur). */
function context(): AudioContext {
  audio ??= new AudioContext();
  if (audio.state === 'suspended') void audio.resume();
  return audio;
}

/** Horloge audio, en secondes : sert à caler les frappes sur le métronome. */
export function audioTime(): number {
  return context().currentTime;
}

/** Retard entre l'horloge audio et le son entendu, à retirer des frappes. */
export function outputLatency(): number {
  const ctx = context();
  return (ctx.outputLatency || 0) + (ctx.baseLatency || 0);
}

/** Clic court de métronome ou de percussion, à l'instant `at` de l'horloge audio. */
export function playClick(at: number, kind: 'accent' | 'beat' | 'note'): void {
  const ctx = context();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = kind === 'note' ? 'triangle' : 'sine';
  osc.frequency.value = kind === 'accent' ? 1600 : kind === 'beat' ? 1100 : 520;
  const level = kind === 'note' ? 0.5 : 0.25;
  const length = kind === 'note' ? 0.12 : 0.05;
  gain.gain.setValueAtTime(level, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + length + 0.01);
}
