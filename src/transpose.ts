// Transposition : déplacer une mélodie d'un intervalle et l'écrire dans la nouvelle tonalité (logique pure).
import { NUMBER_NAMES, QUALITY_NAMES, type IntervalNumber, type Quality } from './intervals';
import { MELODY_RANGE, generateDictation, type Mode, type Motion } from './melody';
import {
  KEY_SIGNATURES, LETTERS, keyAlteration, resolveMeasure, staffIndex,
  type AccidentalSign, type Clef, type KeySignature, type Letter, type ResolvedNote, type WrittenNote,
} from './music';
import { scaleNoteName, tonicFor, type Tonic } from './scales';

export interface TranspositionInterval {
  number: IntervalNumber;
  quality: Quality;
  semitones: number;
}

export const TRANSPOSITION_INTERVALS: Record<string, TranspositionInterval> = {
  m2: { number: 2, quality: 'min', semitones: 1 },
  M2: { number: 2, quality: 'maj', semitones: 2 },
  m3: { number: 3, quality: 'min', semitones: 3 },
  M3: { number: 3, quality: 'maj', semitones: 4 },
  P4: { number: 4, quality: 'perfect', semitones: 5 },
  P5: { number: 5, quality: 'perfect', semitones: 7 },
};

export type IntervalSet = 'small' | 'fourths' | 'all';
export const INTERVAL_SETS: Record<IntervalSet, string[]> = {
  small: ['M2', 'm3', 'M3'],
  fourths: ['P4', 'P5'],
  all: ['m2', 'M2', 'm3', 'M3', 'P4', 'P5'],
};

/** 1 : on monte, -1 : on descend. */
export type Direction = 1 | -1;

export interface TranspositionOptions {
  clef: Clef;
  keys: { key: KeySignature; mode: Mode }[];
  intervals: IntervalSet;
  directions: Direction[];
  maxTargetKey: number; // nombre maximal d'altérations à l'armure d'arrivée
  motion?: Motion;
}

export interface Transposition {
  mode: Mode;
  key: KeySignature;
  targetKey: KeySignature;
  interval: TranspositionInterval;
  direction: Direction;
  /** Degrés de la mélodie depuis la tonique (0 = tonique). */
  degrees: number[];
  measures: ResolvedNote[][];
  target: ResolvedNote[][];
}

const NATURAL: Record<Letter, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Ex. « une quarte juste plus haut », « une tierce mineure plus bas ». */
export function intervalText(interval: TranspositionInterval, direction: Direction): string {
  return `une ${NUMBER_NAMES[interval.number]} ${QUALITY_NAMES[interval.quality]} plus ${direction === 1 ? 'haut' : 'bas'}`;
}

/** Ex. « Sol majeur », « Do♯ mineur ». */
export function tonalityName(key: KeySignature, mode: Mode): string {
  return `${scaleNoteName(tonicOf(key, mode))} ${mode === 'major' ? 'majeur' : 'mineur'}`;
}

export function tonicOf(key: KeySignature, mode: Mode): Tonic {
  return tonicFor(key, mode === 'major' ? 'major' : 'harmonic-minor');
}

/** Transpose une hauteur : la lettre avance de (nombre − 1) notes, la hauteur réelle du nombre de demi-tons. */
export function transposePitch(
  pitch: { letter: Letter; octave: number; midi: number },
  interval: TranspositionInterval,
  direction: Direction,
): { letter: Letter; octave: number; midi: number; alteration: number } {
  const index = staffIndex(pitch.letter, pitch.octave) + direction * (interval.number - 1);
  const letter = LETTERS[((index % 7) + 7) % 7];
  const octave = Math.floor(index / 7);
  const midi = pitch.midi + direction * interval.semitones;
  return { letter, octave, midi, alteration: midi - ((octave + 1) * 12 + NATURAL[letter]) };
}

/** Armure de la tonalité transposée, ou null s'il faudrait plus de 7 altérations. */
export function transposeKey(key: KeySignature, mode: Mode, interval: TranspositionInterval, direction: Direction): KeySignature | null {
  const tonic = tonicOf(key, mode);
  const octave = 4;
  const moved = transposePitch(
    { letter: tonic.letter, octave, midi: (octave + 1) * 12 + NATURAL[tonic.letter] + tonic.alteration },
    interval,
    direction,
  );
  return KEY_SIGNATURES.find((k) => {
    const t = tonicOf(k, mode);
    return t.letter === moved.letter && t.alteration === moved.alteration;
  }) ?? null;
}

/**
 * Écrit des hauteurs dans une armure : un signe seulement quand l'altération diffère de celle
 * qui s'applique déjà (armure ou signe plus tôt dans la mesure, même note).
 */
export function writeInKey(
  measures: { letter: Letter; octave: number; alteration: number }[][],
  key: KeySignature,
): ResolvedNote[][] {
  return measures.map((measure) => {
    const active = new Map<number, number>();
    const written: WrittenNote[] = measure.map(({ letter, octave, alteration }) => {
      const pos = staffIndex(letter, octave);
      const current = active.get(pos) ?? keyAlteration(key, letter);
      let accidental: AccidentalSign | null = null;
      if (alteration !== current) {
        accidental = alteration === 1 ? 'sharp' : alteration === -1 ? 'flat' : 'natural';
        active.set(pos, alteration);
      }
      return { letter, octave, accidental };
    });
    return resolveMeasure(written, key);
  });
}

type Rng = () => number;

/** Une mélodie de 2 mesures et sa transposition, qui tient sur la même portée sans double altération. */
export function generateTransposition(
  options: TranspositionOptions,
  previous: Transposition | null = null,
  rng: Rng = Math.random,
): Transposition {
  const range = MELODY_RANGE[options.clef];
  const candidates = options.keys.flatMap(({ key, mode }) =>
    INTERVAL_SETS[options.intervals].flatMap((name) => options.directions.map((direction) => {
      const interval = TRANSPOSITION_INTERVALS[name];
      const targetKey = transposeKey(key, mode, interval, direction);
      return { key, mode, interval, direction, targetKey };
    })),
  ).filter((c): c is typeof c & { targetKey: KeySignature } =>
    c.targetKey !== null && Math.abs(c.targetKey) <= options.maxTargetKey);
  if (!candidates.length) throw new Error('Aucune transposition possible avec ces options');

  for (let attempt = 0; attempt < 2000; attempt++) {
    const choice = candidates[Math.floor(rng() * candidates.length)];
    // Éviter de reposer exactement la même question deux fois de suite.
    if (previous && candidates.length > 1 && choice.key === previous.key && choice.mode === previous.mode
      && choice.interval === previous.interval && choice.direction === previous.direction) continue;
    const melody = generateDictation({
      clef: options.clef,
      keys: [{ key: choice.key, mode: choice.mode }],
      motion: options.motion ?? 'thirds',
      measures: 2,
    }, rng);
    const moved = melody.measures.map((m) => m.map((note) => transposePitch(note, choice.interval, choice.direction)));
    const flat = moved.flat();
    if (flat.some((n) => Math.abs(n.alteration) > 1)) continue;
    if (flat.some((n) => {
      const pos = staffIndex(n.letter, n.octave);
      return pos < range.low || pos > range.high;
    })) continue;
    return {
      mode: choice.mode,
      key: choice.key,
      targetKey: choice.targetKey,
      interval: choice.interval,
      direction: choice.direction,
      degrees: melody.degrees,
      measures: melody.measures,
      target: writeInKey(moved, choice.targetKey),
    };
  }
  throw new Error('Impossible de générer une transposition');
}

/** Les notes qu'on compte pour transposer une note, ex. Ré → Sol (quarte) : Ré, Mi, Fa, Sol. */
export function countedLetters(from: Letter, number: IntervalNumber, direction: Direction): Letter[] {
  const start = LETTERS.indexOf(from);
  return Array.from({ length: number }, (_, i) => LETTERS[(((start + direction * i) % 7) + 7) % 7]);
}
