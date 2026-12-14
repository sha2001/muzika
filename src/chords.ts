// Accords de trois et quatre sons : construction, renversements, noms français (logique pure).
import {
  CLEF_RANGE, LETTERS, SOLFEGE, alterationSymbol, staffIndex,
  type Alteration, type Clef, type Letter, type ResolvedNote,
} from './music';

export type ChordType =
  | 'major' | 'minor' | 'diminished' | 'augmented'
  | 'dominant7' | 'major7' | 'minor7' | 'half-diminished7' | 'diminished7';

/** Familles proposées dans les options de la page. */
export type ChordFamily = 'major-minor' | 'triads' | 'sevenths' | 'all';

export const FAMILY_TYPES: Record<ChordFamily, ChordType[]> = {
  'major-minor': ['major', 'minor'],
  triads: ['major', 'minor', 'diminished', 'augmented'],
  sevenths: ['dominant7', 'major7', 'minor7', 'half-diminished7', 'diminished7'],
  all: ['major', 'minor', 'diminished', 'augmented', 'dominant7', 'major7', 'minor7', 'half-diminished7', 'diminished7'],
};

/** Demi-tons de chaque note de l'accord au-dessus de la fondamentale : fondamentale, tierce, quinte, septième. */
export const CHORD_SEMITONES: Record<ChordType, number[]> = {
  major: [0, 4, 7],
  minor: [0, 3, 7],
  diminished: [0, 3, 6],
  augmented: [0, 4, 8],
  dominant7: [0, 4, 7, 10],
  major7: [0, 4, 7, 11],
  minor7: [0, 3, 7, 10],
  'half-diminished7': [0, 3, 6, 10],
  diminished7: [0, 3, 6, 9],
};

/** Nom du type tel qu'on le dit après la fondamentale : « Ré majeur », « Sol septième de dominante ». */
export const CHORD_TYPE_NAMES: Record<ChordType, string> = {
  major: 'majeur',
  minor: 'mineur',
  diminished: 'diminué',
  augmented: 'augmenté',
  dominant7: 'septième de dominante',
  major7: 'septième majeure',
  minor7: 'septième mineure',
  'half-diminished7': 'demi-diminué',
  diminished7: 'septième diminuée',
};

/** Libellés courts des boutons. */
export const CHORD_TYPE_LABELS: Record<ChordType, string> = {
  major: 'Majeur',
  minor: 'Mineur',
  diminished: 'Diminué',
  augmented: 'Augmenté',
  dominant7: '7e de dominante',
  major7: '7e majeure',
  minor7: '7e mineure',
  'half-diminished7': 'Demi-diminué',
  diminished7: '7e diminuée',
};

export const INVERSION_NAMES = ['État fondamental', '1er renversement', '2e renversement', '3e renversement'];
export const TONE_NAMES = ['fondamentale', 'tierce', 'quinte', 'septième'];

/** Chiffrage usuel de chaque position (accords de trois sons, puis de quatre sons). */
export function figuredBass(toneCount: number, inversion: number): string {
  return toneCount === 3 ? ['5', '6', '6/4'][inversion] : ['7', '6/5', '4/3', '2'][inversion];
}

const NATURAL_SEMITONES: Record<Letter, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export interface Root {
  letter: Letter;
  alteration: Alteration;
}

export interface ChordExercise {
  root: Root;
  type: ChordType;
  inversion: number; // 0 : état fondamental, 1 : basse sur la tierce, etc.
  /** Notes de l'accord en état fondamental, serrées : fondamentale, tierce, quinte (, septième). */
  tones: ResolvedNote[];
  /** Notes telles qu'écrites sur la portée, de la plus grave à la plus aiguë. */
  notes: ResolvedNote[];
}

export function chordName(chord: Pick<ChordExercise, 'root' | 'type'>): string {
  return `${SOLFEGE[chord.root.letter]}${alterationSymbol(chord.root.alteration)} ${CHORD_TYPE_NAMES[chord.type]}`;
}

/** Note de l'accord à une position donnée de la portée, avec l'altération qui donne le bon nombre de demi-tons. */
function toneAt(pos: number, midi: number): ResolvedNote & { rawAlteration: number } {
  const letter = LETTERS[pos % 7];
  const octave = Math.floor(pos / 7);
  const rawAlteration = midi - ((octave + 1) * 12 + NATURAL_SEMITONES[letter]);
  const alteration = Math.max(-1, Math.min(1, rawAlteration)) as Alteration;
  return {
    letter,
    octave,
    accidental: alteration === 1 ? 'sharp' : alteration === -1 ? 'flat' : null,
    alteration,
    source: alteration === 0 ? 'none' : 'written',
    cancels: null,
    pitchClass: ((midi % 12) + 12) % 12,
    midi,
    rawAlteration,
  };
}

/**
 * Construit l'accord à partir de la position de sa fondamentale sur la portée (`rootPos`).
 * Renvoie null s'il faudrait un double dièse ou un double bémol.
 */
export function buildChord(root: Root, type: ChordType, inversion: number, rootPos: number): ChordExercise | null {
  const semitones = CHORD_SEMITONES[type];
  const rootMidi = (Math.floor(rootPos / 7) + 1) * 12 + NATURAL_SEMITONES[root.letter] + root.alteration;
  // Chaque note de l'accord est une tierce au-dessus de la précédente : 2 lignes/interlignes plus haut.
  const placed = semitones.map((semis, i) => {
    const up = i < inversion ? 7 : 0; // les notes sous la basse passent à l'octave supérieure
    return { tone: i, note: toneAt(rootPos + 2 * i + up, rootMidi + semis + (up ? 12 : 0)) };
  });
  if (placed.some(({ note }) => Math.abs(note.rawAlteration) > 1)) return null;
  const strip = ({ rawAlteration: _, ...note }: ResolvedNote & { rawAlteration: number }): ResolvedNote => note;
  const tones = semitones.map((semis, i) => strip(toneAt(rootPos + 2 * i, rootMidi + semis)));
  const notes = placed
    .sort((a, b) => staffIndex(a.note.letter, a.note.octave) - staffIndex(b.note.letter, b.note.octave))
    .map(({ note }) => strip(note));
  return { root, type, inversion, tones, notes };
}

/** Mi♯, Si♯, Do♭ et Fa♭ sont écartés pour rester lisible. */
function hasUnusualNote(chord: ChordExercise): boolean {
  return chord.notes.some((n) => (n.alteration === 1 && (n.letter === 'E' || n.letter === 'B'))
    || (n.alteration === -1 && (n.letter === 'C' || n.letter === 'F')));
}

type Rng = () => number;

/** Tire un accord des types demandés, placé dans la tessiture de la clé. */
export function generateChord(
  clef: Clef,
  types: ChordType[],
  inversions: boolean,
  previous: Pick<ChordExercise, 'root' | 'type'> | null = null,
  rng: Rng = Math.random,
): ChordExercise {
  const { low, high } = CLEF_RANGE[clef];
  for (;;) {
    const type = types[Math.floor(rng() * types.length)];
    const root: Root = {
      letter: LETTERS[Math.floor(rng() * 7)],
      alteration: ([-1, 0, 0, 1] as Alteration[])[Math.floor(rng() * 4)],
    };
    if (previous && previous.type === type && previous.root.letter === root.letter
      && previous.root.alteration === root.alteration) continue;
    const toneCount = CHORD_SEMITONES[type].length;
    const inversion = inversions ? Math.floor(rng() * toneCount) : 0;

    // Positions de la fondamentale où tout l'accord tient sur la portée et ses lignes supplémentaires.
    const offsets = CHORD_SEMITONES[type].map((_, i) => 2 * i + (i < inversion ? 7 : 0));
    const letterIndex = LETTERS.indexOf(root.letter);
    const positions = [1, 2, 3, 4, 5].map((o) => o * 7 + letterIndex)
      .filter((pos) => pos + Math.min(...offsets) >= low && pos + Math.max(...offsets) <= high);
    if (positions.length === 0) continue;
    const rootPos = positions[Math.floor(rng() * positions.length)];

    const chord = buildChord(root, type, inversion, rootPos);
    if (!chord || hasUnusualNote(chord)) continue;
    return chord;
  }
}
