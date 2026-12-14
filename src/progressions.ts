// Cadences : courtes phrases de quatre accords qui finissent par une cadence (logique pure).
import {
  LETTERS, keyAlteration, resolveMeasure, staffIndex,
  type AccidentalSign, type Alteration, type KeySignature, type ResolvedNote, type WrittenNote,
} from './music';
import { buildScale, tonicFor } from './scales';

export type Mode = 'major' | 'minor';
export type CadenceType = 'perfect' | 'imperfect' | 'half' | 'plagal' | 'deceptive';

export const CADENCE_TYPES: CadenceType[] = ['perfect', 'imperfect', 'half', 'plagal', 'deceptive'];

export const CADENCE_NAMES: Record<CadenceType, string> = {
  perfect: 'Cadence parfaite',
  imperfect: 'Cadence imparfaite',
  half: 'Demi-cadence',
  plagal: 'Cadence plagale',
  deceptive: 'Cadence rompue',
};

/** Définition courte, pour les explications et l'aide-mémoire. */
export const CADENCE_RULES: Record<CadenceType, string> = {
  perfect: 'V puis I, les deux accords à l’état fondamental',
  imperfect: 'V puis I, avec un des deux accords renversé',
  half: 'la phrase s’arrête sur V',
  plagal: 'IV puis I',
  deceptive: 'V puis VI au lieu du I attendu',
};

/** Effet entendu : la phrase semble finie (conclusive) ou en suspens (suspensive). */
export const CADENCE_EFFECT: Record<CadenceType, 'conclusive' | 'suspensive'> = {
  perfect: 'conclusive', imperfect: 'conclusive', half: 'suspensive', plagal: 'conclusive', deceptive: 'suspensive',
};

export const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
/** Degrés utilisés dans les phrases (0 = I). */
export const USED_DEGREES = [0, 1, 3, 4, 5];

export interface Chord {
  degree: number; // 0 = I … 6 = VII
  inversion: number; // 0 = état fondamental, 1 = 1er renversement, 2 = 2e renversement
  notes: ResolvedNote[]; // de la plus grave à la plus aiguë
}

export interface Progression {
  key: KeySignature;
  mode: Mode;
  type: CadenceType;
  chords: Chord[]; // 4 accords ; la cadence est formée des deux derniers
  measures: Chord[][]; // 2 accords (blanches) par mesure
}

export interface ProgressionOptions {
  keys: { key: KeySignature; mode: Mode }[];
  types: CadenceType[];
}

/** Plage des accords : la portée en clé de sol, avec une ligne supplémentaire en dessous. */
export const CHORD_RANGE = { low: staffIndex('C', 4), high: staffIndex('A', 5) };

type Rng = () => number;
const pick = <T>(items: T[], rng: Rng): T => items[Math.floor(rng() * items.length)];

/** Un accord à placer : son degré et les renversements permis (null = celui qui enchaîne le mieux). */
interface Slot {
  degree: number;
  inversions: number[] | null;
}

const ROOT = [0];
const FIRST = [1];

/** Les deux derniers accords de chaque cadence. */
function cadenceSlots(type: CadenceType, mode: Mode, rng: Rng): [Slot, Slot] {
  switch (type) {
    case 'perfect':
      return [{ degree: 4, inversions: ROOT }, { degree: 0, inversions: ROOT }];
    case 'imperfect':
      // V⁶ (la sensible à la basse) puis I, ou V puis I⁶ (la tierce à la basse).
      return rng() < 0.6
        ? [{ degree: 4, inversions: FIRST }, { degree: 0, inversions: ROOT }]
        : [{ degree: 4, inversions: ROOT }, { degree: 0, inversions: FIRST }];
    case 'half':
      // En mineur, le II est diminué : on l'évite.
      return [{ degree: pick(mode === 'major' ? [0, 3, 1] : [0, 3], rng), inversions: null }, { degree: 4, inversions: ROOT }];
    case 'plagal':
      return [{ degree: 3, inversions: ROOT }, { degree: 0, inversions: ROOT }];
    case 'deceptive':
      return [{ degree: 4, inversions: ROOT }, { degree: 5, inversions: ROOT }];
  }
}

/** Le deuxième accord de la phrase, qui mène vers la cadence (le premier est toujours I). */
function approachDegree(type: CadenceType, first: number, mode: Mode, rng: Rng): number {
  if (type === 'plagal') return pick([4, 5], rng);
  if (type === 'half') {
    const options = (mode === 'major' ? [3, 5, 1] : [3, 5]).filter((d) => d !== first);
    return first === 0 ? pick([3, 5], rng) : pick(options.length ? options : [5], rng);
  }
  return pick(mode === 'major' ? [3, 1, 5] : [3, 5], rng); // avant V
}

/** Positions sur la portée des trois notes d'un accord serré. */
function voicing(rootIndex: number, inversion: number): number[] {
  return [0, 1, 2].map((tone) => rootIndex + 2 * tone + (tone < inversion ? 7 : 0)).sort((a, b) => a - b);
}

function distance(a: number[], b: number[]): number {
  return a.reduce((sum, index, i) => sum + Math.abs(index - b[i]), 0);
}

/**
 * Une phrase I – x – cadence, en accords serrés de trois sons. Chaque accord prend le renversement
 * et l'octave qui bougent le moins depuis l'accord précédent, sauf quand la cadence impose l'état
 * fondamental ou un renversement.
 */
export function generateProgression(options: ProgressionOptions, rng: Rng = Math.random): Progression {
  const { key, mode } = pick(options.keys, rng);
  const type = pick(options.types, rng);
  const [penultimate, final] = cadenceSlots(type, mode, rng);
  const slots: Slot[] = [
    { degree: 0, inversions: ROOT },
    { degree: approachDegree(type, penultimate.degree, mode, rng), inversions: null },
    penultimate,
    final,
  ];

  const tonic = tonicFor(key, mode === 'major' ? 'major' : 'harmonic-minor');
  const scale = buildScale(tonic, mode === 'major' ? 'major' : 'harmonic-minor', 4);
  const tonicIndex = staffIndex(tonic.letter, 4);
  const spell = (index: number) => {
    const degree = (((index - tonicIndex) % 7) + 7) % 7;
    return { letter: LETTERS[((index % 7) + 7) % 7], octave: Math.floor(index / 7), alteration: scale[degree].alteration as Alteration };
  };

  let previous: number[] | null = null;
  const placed = slots.map((slot) => {
    const candidates: { inversion: number; indices: number[] }[] = [];
    for (let octave = -2; octave <= 2; octave++) {
      for (const inversion of slot.inversions ?? [0, 1, 2]) {
        const indices = voicing(tonicIndex + slot.degree + 7 * octave, inversion);
        if (indices[0] >= CHORD_RANGE.low && indices[2] <= CHORD_RANGE.high) candidates.push({ inversion, indices });
      }
    }
    const prev = previous;
    const best = prev
      ? candidates.reduce((a, b) => (distance(b.indices, prev) < distance(a.indices, prev) ? b : a))
      : pick(candidates, rng);
    previous = best.indices;
    return { degree: slot.degree, inversion: best.inversion, spelled: best.indices.map(spell) };
  });

  // Écriture : un signe seulement quand l'altération diffère de l'armure ou de ce qui précède dans la mesure.
  const chords: Chord[] = [];
  for (let m = 0; m < 2; m++) {
    const active = new Map<number, Alteration>();
    const pair = placed.slice(2 * m, 2 * m + 2);
    const written: WrittenNote[] = pair.flatMap((chord) => chord.spelled.map(({ letter, octave, alteration }) => {
      const index = staffIndex(letter, octave);
      const expected = active.get(index) ?? keyAlteration(key, letter);
      let accidental: AccidentalSign | null = null;
      if (alteration !== expected) {
        accidental = alteration === 1 ? 'sharp' : alteration === -1 ? 'flat' : 'natural';
        active.set(index, alteration);
      }
      return { letter, octave, accidental };
    }));
    const resolved = resolveMeasure(written, key);
    pair.forEach((chord, i) => chords.push({ degree: chord.degree, inversion: chord.inversion, notes: resolved.slice(3 * i, 3 * i + 3) }));
  }

  return { key, mode, type, chords, measures: [chords.slice(0, 2), chords.slice(2)] };
}

/** La fondamentale d'un accord, quelle que soit sa position. */
export function rootOf(chord: Chord): ResolvedNote {
  return chord.notes[(3 - chord.inversion) % 3];
}

export const INVERSION_WORDS = ['état fondamental', '1er renversement', '2e renversement'];
