// Modes de la gamme majeure : ionien, dorien, phrygien, lydien, mixolydien, éolien, locrien (logique pure).
import {
  KEY_SIGNATURES, LETTERS, keyAlteration, staffIndex,
  type Alteration, type Clef, type KeySignature, type Letter,
} from './music';
import { buildScale, scaleNoteName, tonicFor, type ScaleNote, type Tonic } from './scales';

export type ModeName = 'ionian' | 'dorian' | 'phrygian' | 'lydian' | 'mixolydian' | 'aeolian' | 'locrian';

/** Dans l'ordre des degrés de la gamme majeure : le dorien commence sur le 2e degré, etc. */
export const MODES: ModeName[] = ['ionian', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'aeolian', 'locrian'];

export const MODE_NAMES: Record<ModeName, string> = {
  ionian: 'ionien', dorian: 'dorien', phrygian: 'phrygien', lydian: 'lydien',
  mixolydian: 'mixolydien', aeolian: 'éolien', locrian: 'locrien',
};

export type ModeSet = 'common' | 'all';
export const MODE_SETS: Record<ModeSet, ModeName[]> = {
  common: ['ionian', 'dorian', 'mixolydian', 'aeolian'],
  all: MODES,
};

/** Comparaison avec la gamme majeure ou mineure (naturelle) de même tonique. */
export const MODE_COLOR: Record<ModeName, { reference: 'major' | 'minor'; changes: string; description: string }> = {
  ionian: { reference: 'major', changes: '', description: 'c’est la gamme majeure' },
  dorian: { reference: 'minor', changes: '6te haussée', description: 'comme une gamme mineure, avec la 6te haussée' },
  phrygian: { reference: 'minor', changes: '2de abaissée', description: 'comme une gamme mineure, avec la 2de abaissée' },
  lydian: { reference: 'major', changes: '4te haussée', description: 'comme une gamme majeure, avec la 4te haussée' },
  mixolydian: { reference: 'major', changes: '7e abaissée', description: 'comme une gamme majeure, avec la 7e abaissée' },
  aeolian: { reference: 'minor', changes: '', description: 'c’est la gamme mineure naturelle' },
  locrian: { reference: 'minor', changes: '2de et 5te abaissées', description: 'comme une gamme mineure, avec la 2de et la 5te abaissées' },
};

const MAJOR_STEPS = [2, 2, 1, 2, 2, 2, 1];

/** Écarts (en demi-tons) entre les notes successives du mode. */
export function modeSteps(mode: ModeName): number[] {
  const start = MODES.indexOf(mode);
  return [...MAJOR_STEPS.slice(start), ...MAJOR_STEPS.slice(0, start)];
}

/** La gamme majeure dont le mode utilise les notes (son armure). */
export function parentKey(tonic: Tonic, mode: ModeName): KeySignature | null {
  const degree = MODES.indexOf(mode);
  for (const key of KEY_SIGNATURES) {
    const note = buildScale(tonicFor(key, 'major'), 'major', 4)[degree];
    if (note.letter === tonic.letter && note.alteration === tonic.alteration) return key;
  }
  return null; // il faudrait plus de 7 altérations
}

export function parentTonic(tonic: Tonic, mode: ModeName): Tonic | null {
  const key = parentKey(tonic, mode);
  return key === null ? null : tonicFor(key, 'major');
}

export function modeLabel(tonic: Tonic, mode: ModeName): string {
  return `${scaleNoteName(tonic)} ${MODE_NAMES[mode]}`;
}

/** Les huit notes du mode, de la tonique à l'octave : les altérations sont celles de la gamme mère. */
export function buildMode(tonic: Tonic, mode: ModeName, octave: number): ScaleNote[] {
  const key = parentKey(tonic, mode)!;
  const start = staffIndex(tonic.letter, octave);
  const NATURAL: Record<Letter, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  return Array.from({ length: 8 }, (_, i) => {
    const index = start + i;
    const letter = LETTERS[index % 7];
    const noteOctave = Math.floor(index / 7);
    const alteration = keyAlteration(key, letter);
    return { letter, octave: noteOctave, alteration, midi: (noteOctave + 1) * 12 + NATURAL[letter] + alteration };
  });
}

/** Notes qui diffèrent de la gamme majeure ou mineure de même tonique (ex. Fa♯ pour Do lydien). */
export function characteristicNotes(tonic: Tonic, mode: ModeName): ScaleNote[] {
  const reference = MODE_COLOR[mode].reference === 'major' ? 'ionian' : 'aeolian';
  const notes = buildMode(tonic, mode, 4);
  const ref = buildMode(tonic, reference, 4);
  return notes.filter((note, i) => note.alteration !== ref[i].alteration);
}

export type TonicSet = 'c' | 'white' | 'all';

export interface ModeQuestion {
  tonic: Tonic;
  mode: ModeName;
  parent: KeySignature;
}

type Rng = () => number;
const pick = <T>(items: T[], rng: Rng): T => items[Math.floor(rng() * items.length)];

/**
 * Une question : un mode de la liste, sur Do (`c`), sur une note de la gamme de Do majeur (`white`,
 * les modes « sans altération »), ou sur une tonique dont la gamme mère a au plus 4 altérations (`all`).
 */
export function generateModeQuestion(
  modes: ModeName[],
  tonics: TonicSet,
  previous: ModeQuestion | null,
  rng: Rng = Math.random,
): ModeQuestion {
  for (;;) {
    const mode = pick(modes, rng);
    let tonic: Tonic;
    if (tonics === 'c') {
      tonic = { letter: 'C', alteration: 0 };
    } else {
      const key = tonics === 'white' ? 0 : pick([-4, -3, -2, -1, 0, 1, 2, 3, 4], rng);
      const note = buildScale(tonicFor(key, 'major'), 'major', 4)[MODES.indexOf(mode)];
      tonic = { letter: note.letter, alteration: note.alteration as Alteration };
    }
    const parent = parentKey(tonic, mode);
    if (parent === null) continue;
    const question = { tonic, mode, parent };
    if (previous && previous.mode === mode && previous.tonic.letter === tonic.letter && previous.tonic.alteration === tonic.alteration) continue;
    return question;
  }
}

/** Octave de la tonique pour que la gamme tienne sur la portée. */
export function modeOctave(clef: Clef, tonic: Tonic): number {
  const index = LETTERS.indexOf(tonic.letter);
  if (clef === 'treble') return 4;
  return index <= 2 ? 3 : 2;
}
