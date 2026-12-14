// Dictée musicale : génération de courtes mélodies tonales (logique pure).
import {
  LETTERS, keyAlteration, resolveMeasure, staffIndex,
  type AccidentalSign, type Clef, type KeySignature, type ResolvedNote, type WrittenNote,
} from './music';
import { tonicFor } from './scales';

export type Mode = 'major' | 'minor';
/** Mouvement mélodique : degrés conjoints, avec tierces, ou avec sauts jusqu'à l'octave. */
export type Motion = 'steps' | 'thirds' | 'leaps';

export interface DictationOptions {
  clef: Clef;
  keys: { key: KeySignature; mode: Mode }[];
  motion: Motion;
  measures: number; // 4 noires par mesure, au moins 2 mesures pour finir sur la tonique
}

export interface Dictation {
  key: KeySignature;
  mode: Mode;
  /** Degrés depuis la tonique de départ (0 = tonique, 4 = quinte au-dessus, -3 = quinte en dessous…). */
  degrees: number[];
  measures: ResolvedNote[][];
}

export const NOTES_PER_MEASURE = 4;

/** Écarts de degrés permis, avec leur poids. */
const MOTION_STEPS: Record<Motion, [step: number, weight: number][]> = {
  steps: [[1, 5], [-1, 5], [0, 1]],
  thirds: [[1, 4], [-1, 4], [2, 2], [-2, 2], [0, 1]],
  leaps: [[1, 4], [-1, 4], [2, 2], [-2, 2], [3, 1], [-3, 1], [4, 1], [-4, 1], [7, 0.5], [-7, 0.5], [0, 0.5]],
};

/** Plage de la mélodie : la portée et une ligne supplémentaire de chaque côté. */
export const MELODY_RANGE: Record<Clef, { low: number; high: number }> = {
  treble: { low: staffIndex('C', 4), high: staffIndex('A', 5) },
  bass: { low: staffIndex('E', 2), high: staffIndex('C', 4) },
};

export const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

/** Degré dans la gamme, de 0 (tonique) à 6 (sensible). */
export function scaleDegree(degree: number): number {
  return ((degree % 7) + 7) % 7;
}

type Rng = () => number;

function weighted(choices: [number, number][], rng: Rng): number {
  const total = choices.reduce((sum, [, w]) => sum + w, 0);
  let r = rng() * total;
  for (const [value, weight] of choices) {
    r -= weight;
    if (r < 0) return value;
  }
  return choices[choices.length - 1][0];
}

/** Hauteur (en demi-tons) d'un degré, pour écarter les intervalles difficiles à chanter. */
function semitonesOf(degree: number, mode: Mode): number {
  const scale = mode === 'major' ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 11]; // mineur harmonique
  return Math.floor(degree / 7) * 12 + scale[scaleDegree(degree)];
}

/** Intervalle à écarter : triton, seconde augmentée (6e → 7e degré en mineur), saut augmenté ou diminué. */
function awkward(from: number, to: number, mode: Mode): boolean {
  const steps = Math.abs(to - from);
  if (steps === 0) return false;
  const semitones = Math.abs(semitonesOf(to, mode) - semitonesOf(from, mode));
  const natural = [0, 2, 4, 5, 7, 9, 11, 12][steps] ?? 12; // taille majeure ou juste
  if (steps === 3 || steps === 4 || steps === 7) return semitones !== natural; // quarte, quinte, octave justes
  return semitones !== natural && semitones !== natural - 1; // secondes, tierces : majeures ou mineures
}

/** Écrit les degrés comme notes, avec la sensible haussée en mineur (signe écrit une fois par mesure et par note). */
function writeMelody(degrees: number[], tonicIndex: number, key: KeySignature, mode: Mode): ResolvedNote[][] {
  const measures: ResolvedNote[][] = [];
  for (let m = 0; m < degrees.length / NOTES_PER_MEASURE; m++) {
    const raised = new Set<number>();
    const written: WrittenNote[] = degrees.slice(m * NOTES_PER_MEASURE, (m + 1) * NOTES_PER_MEASURE).map((degree) => {
      const index = tonicIndex + degree;
      const letter = LETTERS[((index % 7) + 7) % 7];
      const octave = Math.floor(index / 7);
      let accidental: AccidentalSign | null = null;
      if (mode === 'minor' && scaleDegree(degree) === 6 && !raised.has(index)) {
        raised.add(index);
        accidental = keyAlteration(key, letter) === -1 ? 'natural' : 'sharp';
      }
      return { letter, octave, accidental };
    });
    measures.push(resolveMeasure(written, key));
  }
  return measures;
}

/**
 * Une mélodie de `measures` mesures en noires : commence sur la tonique (parfois sur la tierce ou la quinte),
 * finit sur la tonique, reste dans la portée et évite les intervalles difficiles.
 */
export function generateDictation(options: DictationOptions, rng: Rng = Math.random): Dictation {
  const { key, mode } = options.keys[Math.floor(rng() * options.keys.length)];
  const tonic = tonicFor(key, mode === 'major' ? 'major' : 'harmonic-minor');
  const range = MELODY_RANGE[options.clef];
  const letterIndex = LETTERS.indexOf(tonic.letter);
  // Tonique placée pour laisser au moins une quinte au-dessus ; quand deux octaves conviennent, au hasard.
  const lowest = range.low + ((letterIndex - range.low) % 7 + 7) % 7;
  const placements = [lowest, lowest + 7].filter((t) => t + 4 <= range.high);
  const tonicIndex = placements[Math.floor(rng() * placements.length)];
  const length = options.measures * NOTES_PER_MEASURE;
  const steps = MOTION_STEPS[options.motion];
  const fits = (degree: number) => tonicIndex + degree >= range.low && tonicIndex + degree <= range.high;
  // Départ sur la tonique le plus souvent, parfois sur la tierce ou la quinte.
  const starts = [0, 0, 2, 4].filter(fits);

  for (let attempt = 0; attempt < 5000; attempt++) {
    const degrees = [starts[Math.floor(rng() * starts.length)]];
    while (degrees.length < length - 1) {
      const previous = degrees[degrees.length - 1];
      const next = previous + weighted(steps, rng);
      if (!fits(next) || awkward(previous, next, mode)) continue;
      if (next === previous && degrees.length >= 2 && degrees[degrees.length - 2] === previous) continue; // pas trois fois la même note
      degrees.push(next);
    }
    // Dernière note : une tonique atteignable depuis l'avant-dernière.
    const previous = degrees[degrees.length - 1];
    const endings = steps
      .map(([step]) => previous + step)
      .filter((d) => scaleDegree(d) === 0 && d !== previous && fits(d) && !awkward(previous, d, mode));
    if (!endings.length) continue;
    degrees.push(endings[Math.floor(rng() * endings.length)]);
    // Une mélodie qui bouge : au moins quatre notes différentes.
    if (new Set(degrees).size < 4) continue;
    return { key, mode, degrees, measures: writeMelody(degrees, tonicIndex, key, mode) };
  }
  throw new Error('Impossible de générer une mélodie');
}

/** Écart entre deux notes de la mélodie, ex. « ↗ 2de », « ↘ 5te », « = ». */
export function stepLabel(from: number, to: number): string {
  const steps = Math.abs(to - from);
  if (steps === 0) return '=';
  const names = ['', '2de', '3ce', '4te', '5te', '6te', '7e', '8ve'];
  return `${to > from ? '↗' : '↘'} ${names[steps] ?? `${steps + 1}e`}`;
}

/** Description d'un mouvement pour les indices : « monte d'une seconde », « descend d'une tierce ». */
export function stepWords(from: number, to: number): string {
  const steps = Math.abs(to - from);
  if (steps === 0) return 'est la même que la précédente';
  const names = ['', 'seconde', 'tierce', 'quarte', 'quinte', 'sixte', 'septième', 'octave'];
  return `${to > from ? 'monte' : 'descend'} d'une ${names[steps]}`;
}
