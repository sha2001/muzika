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
