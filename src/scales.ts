// Gammes majeures et mineures : construction, noms français, génération d'exercices (logique pure).
import {
  CLEF_RANGE, KEY_SIGNATURES, LETTERS, SOLFEGE, alterationSymbol, keySignatureNotes, staffIndex,
  type Alteration, type Clef, type KeySignature, type Letter,
} from './music';

export type ScaleType = 'major' | 'natural-minor' | 'harmonic-minor' | 'melodic-minor';

export const SCALE_TYPES: ScaleType[] = ['major', 'natural-minor', 'harmonic-minor', 'melodic-minor'];

export const SCALE_TYPE_NAMES: Record<ScaleType, string> = {
  major: 'majeur',
  'natural-minor': 'mineur naturel',
  'harmonic-minor': 'mineur harmonique',
  'melodic-minor': 'mineur mélodique',
};

/** Écarts en demi-tons entre degrés voisins (forme ascendante pour la mineure mélodique). */
export const SCALE_STEPS: Record<ScaleType, number[]> = {
  major: [2, 2, 1, 2, 2, 2, 1],
  'natural-minor': [2, 1, 2, 2, 1, 2, 2],
  'harmonic-minor': [2, 1, 2, 2, 1, 3, 1],
  'melodic-minor': [2, 1, 2, 2, 2, 2, 1],
};

const NATURAL_SEMITONES: Record<Letter, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Une note de la gamme ; l'altération peut sortir de -1..1 (double dièse), d'où le type nombre. */
export interface ScaleNote {
  letter: Letter;
  octave: number;
  alteration: number;
  midi: number;
}

export interface Tonic {
  letter: Letter;
  alteration: Alteration;
}

export function scaleNoteName(note: Pick<ScaleNote, 'letter' | 'alteration'>): string {
  return SOLFEGE[note.letter] + alterationSymbol(note.alteration as Alteration);
}

/** Construit les 8 notes (tonique à l'octave) : un nom de note par degré, l'altération suit les écarts. */
export function buildScale(tonic: Tonic, type: ScaleType, octave: number): ScaleNote[] {
  const start = staffIndex(tonic.letter, octave);
  const tonicMidi = (octave + 1) * 12 + NATURAL_SEMITONES[tonic.letter] + tonic.alteration;
  let target = tonicMidi;
  return Array.from({ length: 8 }, (_, degree) => {
    if (degree > 0) target += SCALE_STEPS[type][degree - 1];
    const pos = start + degree;
    const letter = LETTERS[pos % 7];
    const noteOctave = Math.floor(pos / 7);
    const natural = (noteOctave + 1) * 12 + NATURAL_SEMITONES[letter];
    return { letter, octave: noteOctave, alteration: target - natural, midi: target };
  });
}

/** Tonique majeure de chaque armure, et tonique mineure relative (6e degré de la majeure). */
const MAJOR_TONICS: Record<number, Tonic> = {
  [-7]: { letter: 'C', alteration: -1 }, [-6]: { letter: 'G', alteration: -1 }, [-5]: { letter: 'D', alteration: -1 },
  [-4]: { letter: 'A', alteration: -1 }, [-3]: { letter: 'E', alteration: -1 }, [-2]: { letter: 'B', alteration: -1 },
  [-1]: { letter: 'F', alteration: 0 }, 0: { letter: 'C', alteration: 0 }, 1: { letter: 'G', alteration: 0 },
  2: { letter: 'D', alteration: 0 }, 3: { letter: 'A', alteration: 0 }, 4: { letter: 'E', alteration: 0 },
  5: { letter: 'B', alteration: 0 }, 6: { letter: 'F', alteration: 1 }, 7: { letter: 'C', alteration: 1 },
};

export function tonicFor(key: KeySignature, type: ScaleType): Tonic {
  const major = MAJOR_TONICS[key];
  if (type === 'major') return major;
  const sixth = buildScale(major, 'major', 4)[5];
  return { letter: sixth.letter, alteration: sixth.alteration as Alteration };
}

export interface ScaleExercise {
  key: KeySignature; // armure de la tonalité
  type: ScaleType;
  tonic: Tonic;
  notes: ScaleNote[]; // 8 notes, de la tonique à l'octave
}

/** Nom de la gamme, ex. « Ré majeur », « Si mineur harmonique ». */
export function scaleName(exercise: Pick<ScaleExercise, 'tonic' | 'type'>): string {
  return `${scaleNoteName(exercise.tonic)} ${SCALE_TYPE_NAMES[exercise.type]}`;
}

/** Notes que l'armure de la tonalité altère, puis degrés haussés par la mineure harmonique ou mélodique. */
export function scaleSummary(exercise: ScaleExercise): { keyNotes: string[]; raised: string[] } {
  const keyNotes = keySignatureNotes(exercise.key)
    .map((letter) => SOLFEGE[letter] + (exercise.key > 0 ? '♯' : '♭'));
  const raisedDegrees = exercise.type === 'harmonic-minor' ? [6] : exercise.type === 'melodic-minor' ? [5, 6] : [];
  const raised = raisedDegrees.map((d) => scaleNoteName(exercise.notes[d]));
  return { keyNotes, raised };
}

type Rng = () => number;

/**
 * Tire une gamme parmi les types demandés, dont l'armure a au plus `maxAccidentals` altérations,
 * sans double dièse ni double bémol, et placée dans la tessiture de la clé.
 */
export function generateScale(
  clef: Clef,
  types: ScaleType[],
  maxAccidentals: number,
  previous: Pick<ScaleExercise, 'key' | 'type'> | null = null,
  rng: Rng = Math.random,
): ScaleExercise {
  const { low, high } = CLEF_RANGE[clef];
  const possible = types.flatMap((type) => KEY_SIGNATURES
    .filter((key) => Math.abs(key) <= maxAccidentals)
    .map((key) => ({ key, type, tonic: tonicFor(key, type) }))
    .filter(({ tonic, type: t }) => buildScale(tonic, t, 4).every((n) => Math.abs(n.alteration) <= 1)));
  // Pas deux fois la même gamme de suite, sauf s'il n'y en a qu'une possible.
  const others = possible.filter((c) => !(previous && previous.key === c.key && previous.type === c.type));
  const candidates = others.length > 0 ? others : possible;

  const { key, type, tonic } = candidates[Math.floor(rng() * candidates.length)];
  // Octaves où la gamme entière tient dans la tessiture ; on en tire une.
  const octaves = [1, 2, 3, 4, 5].filter((o) => {
    const start = staffIndex(tonic.letter, o);
    return start >= low && start + 7 <= high;
  });
  const octave = octaves[Math.floor(rng() * octaves.length)];
  return { key, type, tonic, notes: buildScale(tonic, type, octave) };
}
