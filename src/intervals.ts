// Intervalles : calcul, noms français et génération d'exercices (logique pure, sans DOM).
import {
  CLEF_RANGE, LETTERS, resolveMeasure, staffIndex,
  type AccidentalSign, type Clef, type ResolvedNote, type WrittenNote,
} from './music';

export type IntervalNumber = 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type Quality = 'dim' | 'min' | 'maj' | 'perfect' | 'aug';

export interface Interval {
  number: IntervalNumber;
  quality: Quality;
  semitones: number;
}

export const INTERVAL_NUMBERS: IntervalNumber[] = [2, 3, 4, 5, 6, 7, 8];

export const NUMBER_NAMES: Record<IntervalNumber, string> = {
  2: 'seconde', 3: 'tierce', 4: 'quarte', 5: 'quinte', 6: 'sixte', 7: 'septième', 8: 'octave',
};

export const QUALITY_NAMES: Record<Quality, string> = {
  dim: 'diminuée', min: 'mineure', maj: 'majeure', perfect: 'juste', aug: 'augmentée',
};

/** Quartes, quintes et octaves sont justes ; les autres sont majeures ou mineures. */
export function isPerfectNumber(number: IntervalNumber): boolean {
  return number === 4 || number === 5 || number === 8;
}

/** Qualités possibles pour un nombre, de la plus petite à la plus grande. */
export function qualitiesFor(number: IntervalNumber): Quality[] {
  return isPerfectNumber(number) ? ['dim', 'perfect', 'aug'] : ['dim', 'min', 'maj', 'aug'];
}

/** Demi-tons de l'intervalle majeur ou juste, de l'unisson (1) à l'octave (8). */
const REFERENCE_SEMITONES = [0, 0, 2, 4, 5, 7, 9, 11, 12];

/**
 * Intervalle entre deux notes, quel que soit leur ordre.
 * Renvoie null hors du cadre de l'exercice : unisson, plus d'une octave, ou doublement augmenté/diminué.
 */
export function intervalBetween(a: ResolvedNote, b: ResolvedNote): Interval | null {
  const [low, high] = staffIndex(a.letter, a.octave) <= staffIndex(b.letter, b.octave) ? [a, b] : [b, a];
  const number = staffIndex(high.letter, high.octave) - staffIndex(low.letter, low.octave) + 1;
  if (number < 2 || number > 8) return null;
  const semitones = high.midi - low.midi;
  const diff = semitones - REFERENCE_SEMITONES[number];
  const n = number as IntervalNumber;
  const quality: Quality | undefined = isPerfectNumber(n)
    ? ({ [-1]: 'dim', 0: 'perfect', 1: 'aug' } as Record<number, Quality>)[diff]
    : ({ [-2]: 'dim', [-1]: 'min', 0: 'maj', 1: 'aug' } as Record<number, Quality>)[diff];
  return quality ? { number: n, quality, semitones } : null;
}

/** Ex. « tierce majeure », « octave juste ». */
export function intervalName(interval: Pick<Interval, 'number' | 'quality'>): string {
  return `${NUMBER_NAMES[interval.number]} ${QUALITY_NAMES[interval.quality]}`;
}

/** Ex. 1 → « ½ ton », 4 → « 2 tons », 5 → « 2 tons et demi ». */
export function tonesText(semitones: number): string {
  if (semitones === 0) return '0 ton';
  if (semitones === 1) return '½ ton';
  const whole = Math.floor(semitones / 2);
  const tons = `${whole} ton${whole > 1 ? 's' : ''}`;
  return semitones % 2 ? `${tons} et demi` : tons;
}

/** Niveaux : nombre seul (notes naturelles), nombre + qualité, puis avec altérations. */
export type IntervalLevel = 'number' | 'quality' | 'accidentals';
export type Presentation = 'ascending' | 'descending' | 'harmonic';

export interface IntervalExercise {
  /** Les deux notes dans l'ordre où elles sont jouées (ensemble si harmonique). */
  notes: [ResolvedNote, ResolvedNote];
  interval: Interval;
  presentation: Presentation;
}

type Rng = () => number;

function randomAccidental(letter: WrittenNote['letter'], rng: Rng): AccidentalSign | null {
  const r = rng();
  if (r < 0.2 && letter !== 'E' && letter !== 'B') return 'sharp';
  if (r < 0.4 && letter !== 'C' && letter !== 'F') return 'flat';
  return null;
}

/** Tire un intervalle de 2 à 8 dont les deux notes restent dans la tessiture de la clé. */
export function generateInterval(
  clef: Clef,
  level: IntervalLevel,
  presentation: Presentation,
  rng: Rng = Math.random,
): IntervalExercise {
  const { low, high } = CLEF_RANGE[clef];
  for (;;) {
    const number = INTERVAL_NUMBERS[Math.floor(rng() * INTERVAL_NUMBERS.length)];
    const lowPos = low + Math.floor(rng() * (high - low - number + 2));
    const highPos = lowPos + number - 1;
    const written = [lowPos, highPos].map((pos): WrittenNote => {
      const letter = LETTERS[pos % 7];
      return {
        letter,
        octave: Math.floor(pos / 7),
        accidental: level === 'accidentals' ? randomAccidental(letter, rng) : null,
      };
    });
    // Les deux notes sont sur des lignes différentes : la règle de la mesure ne les lie pas.
    const [lowNote, highNote] = resolveMeasure(written);
    const interval = intervalBetween(lowNote, highNote);
    // Doublement augmenté ou diminué, ou seconde diminuée (deux notes qui sonnent pareil) : on recommence.
    if (!interval || interval.semitones === 0) continue;
    const notes: [ResolvedNote, ResolvedNote] = presentation === 'descending'
      ? [highNote, lowNote]
      : [lowNote, highNote];
    return { notes, interval, presentation };
  }
}

/** Effet d'une altération sur la taille de l'intervalle. */
export interface Adjustment {
  note: ResolvedNote;
  position: 'low' | 'high'; // note grave ou aiguë
  /** +1 : l'altération écarte les notes d'un demi-ton ; -1 : elle les rapproche. */
  effect: 1 | -1;
}

/** Éléments pour expliquer pas à pas comment on trouve (ou construit) un intervalle. */
export interface IntervalExplanation {
  low: ResolvedNote;
  high: ResolvedNote;
  /** Noms de notes de la grave à l'aiguë, extrêmes compris : leur nombre donne le nom de l'intervalle. */
  degrees: ResolvedNote['letter'][];
  /** Demi-tons entre deux noms de notes voisins, sans altération (1 pour Mi–Fa et Si–Do, sinon 2). */
  steps: number[];
  /** L'intervalle entre les mêmes noms de notes, sans altération. */
  natural: Interval;
  adjustments: Adjustment[];
  interval: Interval;
}

const NATURAL_SEMITONES: Record<ResolvedNote['letter'], number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function explainInterval(notes: [ResolvedNote, ResolvedNote]): IntervalExplanation | null {
  const interval = intervalBetween(...notes);
  if (!interval) return null;
  const [low, high] = staffIndex(notes[0].letter, notes[0].octave) <= staffIndex(notes[1].letter, notes[1].octave)
    ? notes
    : [notes[1], notes[0]];

  const start = staffIndex(low.letter, low.octave);
  const degrees = Array.from({ length: interval.number }, (_, i) => LETTERS[(start + i) % 7]);
  const steps = degrees.slice(1).map((letter, i) => (NATURAL_SEMITONES[letter] - NATURAL_SEMITONES[degrees[i]] + 12) % 12);

  const naturalNote = (note: ResolvedNote): ResolvedNote => resolveMeasure([{ letter: note.letter, octave: note.octave, accidental: null }])[0];
  const natural = intervalBetween(naturalNote(low), naturalNote(high))!; // entre notes naturelles : toujours dans le cadre

  const adjustments: Adjustment[] = [];
  if (low.alteration !== 0) adjustments.push({ note: low, position: 'low', effect: low.alteration === 1 ? -1 : 1 });
  if (high.alteration !== 0) adjustments.push({ note: high, position: 'high', effect: high.alteration === 1 ? 1 : -1 });

  return { low, high, degrees, steps, natural, adjustments, interval };
}

/** Demi-tons de l'intervalle majeur (ou juste) et, sauf pour les justes, du mineur. */
export function referenceSemitones(number: IntervalNumber): { major: number; minor: number | null } {
  const major = REFERENCE_SEMITONES[number];
  return { major, minor: isPerfectNumber(number) ? null : major - 1 };
}
