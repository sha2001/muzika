// Logique musicale pure (sans DOM) : notes, armures, altérations, génération d'exercices.

export type Letter = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';
export type AccidentalSign = 'sharp' | 'flat' | 'natural';
/** Clés de sol, de fa, et clés d'ut 1re, 3e et 4e ligne (noms VexFlow : soprano, alto, ténor). */
export type Clef = 'treble' | 'bass' | 'soprano' | 'alto' | 'tenor';
export type Alteration = -1 | 0 | 1;
/** Armure : nombre de dièses (positif) ou de bémols (négatif), de -7 à 7. */
export type KeySignature = number;

/** Une note telle qu'elle est écrite sur la portée. */
export interface WrittenNote {
  letter: Letter;
  octave: number; // octave scientifique : C4 = do central
  accidental: AccidentalSign | null; // signe affiché devant la note, s'il y en a un
}

/** D'où vient l'altération qui s'applique à une note. */
export type AlterationSource =
  | 'written' // signe écrit devant la note
  | 'measure' // signe (dièse, bémol ou bécarre) écrit plus tôt dans la mesure, sur la même note
  | 'key' // armure
  | 'none';

/** Une note écrite + sa hauteur réelle, compte tenu de l'armure et des altérations de la mesure. */
export interface ResolvedNote extends WrittenNote {
  alteration: Alteration; // altération effective
  source: AlterationSource;
  /** Pour un bécarre : ce qu'il annule (l'armure, ou un signe plus tôt dans la mesure). */
  cancels: 'key' | 'measure' | null;
  pitchClass: number; // 0 = Do … 11 = Si : la touche du clavier à trouver
  midi: number; // hauteur réelle, pour le son
}

export const LETTERS: Letter[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const SEMITONES: Record<Letter, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const SOLFEGE: Record<Letter, string> = {
  C: 'Do', D: 'Ré', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si',
};
const SIGN_VALUE: Record<AccidentalSign, Alteration> = { sharp: 1, flat: -1, natural: 0 };

/** Ordre des dièses et des bémols à l'armure. */
export const SHARP_ORDER: Letter[] = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
export const FLAT_ORDER: Letter[] = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];

/** Tonalités majeure et mineure relative de chaque armure, de 7 bémols (-7) à 7 dièses (7). */
const KEY_NAMES_BY_SIGNATURE: Record<number, [major: string, minor: string]> = {
  [-7]: ['Do♭', 'La♭'], [-6]: ['Sol♭', 'Mi♭'], [-5]: ['Ré♭', 'Si♭'], [-4]: ['La♭', 'Fa'],
  [-3]: ['Mi♭', 'Do'], [-2]: ['Si♭', 'Sol'], [-1]: ['Fa', 'Ré'], 0: ['Do', 'La'],
  1: ['Sol', 'Mi'], 2: ['Ré', 'Si'], 3: ['La', 'Fa♯'], 4: ['Mi', 'Do♯'],
  5: ['Si', 'Sol♯'], 6: ['Fa♯', 'Ré♯'], 7: ['Do♯', 'La♯'],
};

export const KEY_SIGNATURES: KeySignature[] = [0, 1, 2, 3, 4, 5, 6, 7, -1, -2, -3, -4, -5, -6, -7];

/** Nom des 12 touches d'une octave, de Do à Si. */
export const KEY_NAMES: string[] = [
  'Do', 'Do♯ / Ré♭', 'Ré', 'Ré♯ / Mi♭', 'Mi', 'Fa', 'Fa♯ / Sol♭', 'Sol', 'Sol♯ / La♭', 'La', 'La♯ / Si♭', 'Si',
];

/** Notes altérées par l'armure, dans l'ordre où elles sont écrites. */
export function keySignatureNotes(key: KeySignature): Letter[] {
  return key >= 0 ? SHARP_ORDER.slice(0, key) : FLAT_ORDER.slice(0, -key);
}

/** Altération que l'armure donne à une lettre (toutes octaves). */
export function keyAlteration(key: KeySignature, letter: Letter): Alteration {
  if (key > 0 && SHARP_ORDER.slice(0, key).includes(letter)) return 1;
  if (key < 0 && FLAT_ORDER.slice(0, -key).includes(letter)) return -1;
  return 0;
}

/** Ex. « 2♯ — Ré majeur / Si mineur ». */
export function keySignatureLabel(key: KeySignature): string {
  const [major, minor] = KEY_NAMES_BY_SIGNATURE[key];
  const count = key === 0 ? 'Sans altération' : `${Math.abs(key)}${key > 0 ? '♯' : '♭'}`;
  return `${count} — ${major} majeur / ${minor} mineur`;
}

/** Position verticale sur la portée (une unité = une ligne ou un interligne). */
export function staffIndex(letter: Letter, octave: number): number {
  return octave * 7 + LETTERS.indexOf(letter);
}

function fromStaffIndex(index: number): { letter: Letter; octave: number } {
  return { letter: LETTERS[index % 7], octave: Math.floor(index / 7) };
}

/**
 * Note de la 1re ligne (en bas) de chaque clé. La clé d'ut place le Do central (Do4)
 * sur la ligne qu'elle désigne : 1re ligne (ut 1), 3e (ut 3) ou 4e (ut 4).
 */
export const CLEF_BOTTOM_LINE: Record<Clef, number> = {
  treble: staffIndex('E', 4),
  bass: staffIndex('G', 2),
  soprano: staffIndex('C', 4),
  alto: staffIndex('F', 3),
  tenor: staffIndex('D', 3),
};

/** Plage de notes autour de la portée, avec `ledger` lignes supplémentaires au-dessus et en dessous. */
export function clefRange(clef: Clef, ledger: number): { low: number; high: number } {
  const bottom = CLEF_BOTTOM_LINE[clef];
  return { low: bottom - 2 * ledger, high: bottom + 8 + 2 * ledger };
}

/** Plage de notes par clé : deux lignes supplémentaires au-dessus et en dessous. */
export const CLEF_RANGE = Object.fromEntries(
  (Object.keys(CLEF_BOTTOM_LINE) as Clef[]).map((clef) => [clef, clefRange(clef, 2)]),
) as Record<Clef, { low: number; high: number }>;

export function alterationSymbol(alteration: Alteration): string {
  return alteration === 1 ? '♯' : alteration === -1 ? '♭' : '';
}

export function alterationWord(alteration: Alteration): string {
  return alteration === 1 ? 'dièse' : alteration === -1 ? 'bémol' : 'bécarre';
}

/** Nom français de la hauteur réelle, ex. « Fa♯ ». */
export function noteName(note: Pick<ResolvedNote, 'letter' | 'alteration'>): string {
  return SOLFEGE[note.letter] + alterationSymbol(note.alteration);
}

/**
 * Applique la règle de solfège : l'armure altère toutes les notes de ce nom, à toutes les octaves ;
 * une altération accidentelle vaut pour la même note (même octave) jusqu'à la fin de la mesure
 * et remplace l'armure ; un bécarre annule l'une comme l'autre.
 */
export function resolveMeasure(notes: WrittenNote[], key: KeySignature = 0): ResolvedNote[] {
  const active = new Map<number, Alteration>();
  return notes.map((note) => {
    const pos = staffIndex(note.letter, note.octave);
    const fromKey = keyAlteration(key, note.letter);
    const before = active.get(pos);
    let source: AlterationSource;
    let cancels: ResolvedNote['cancels'] = null;

    if (note.accidental) {
      source = 'written';
      if (note.accidental === 'natural') {
        if (before !== undefined && before !== 0) cancels = 'measure';
        else if (before === undefined && fromKey !== 0) cancels = 'key';
      }
      active.set(pos, SIGN_VALUE[note.accidental]);
    }
    const alteration = active.get(pos) ?? fromKey;
    if (!note.accidental) {
      source = before !== undefined ? 'measure' : fromKey !== 0 ? 'key' : 'none';
    }
    const semis = SEMITONES[note.letter] + alteration;
    return {
      ...note,
      alteration,
      source: source!,
      cancels,
      pitchClass: (semis + 12) % 12,
      midi: (note.octave + 1) * 12 + semis,
    };
  });
}

export interface ExerciseOptions {
  clef: Clef;
  keySignature: KeySignature;
  accidentals: boolean;
  measures: number;
  notesPerMeasure: number;
}

export const DEFAULT_OPTIONS: ExerciseOptions = {
  clef: 'treble',
  keySignature: 0,
  accidentals: true,
  measures: 2,
  notesPerMeasure: 4,
};

/** Mi♯, Si♯, Do♭ et Fa♭ ne sont jamais écrits comme altérations accidentelles. */
function isUnusual(letter: Letter, alteration: Alteration): boolean {
  return (alteration === 1 && (letter === 'E' || letter === 'B'))
    || (alteration === -1 && (letter === 'C' || letter === 'F'));
}

type Rng = () => number;

function pick<T>(items: T[], rng: Rng): T {
  return items[Math.floor(rng() * items.length)];
}

/** Génère une série de mesures ; chaque mesure est une liste de notes résolues. */
export function generateExercise(
  options: ExerciseOptions = DEFAULT_OPTIONS,
  rng: Rng = Math.random,
): ResolvedNote[][] {
  const { low, high } = CLEF_RANGE[options.clef];
  const key = options.keySignature;
  // Plus l'armure est chargée, moins on écrit d'altérations accidentelles :
  // la lecture de l'armure suffit déjà à la difficulté (100 % sans armure, ~50 % à 7 altérations).
  const density = 1 - 0.07 * Math.abs(key);
  const measures: ResolvedNote[][] = [];
  let previous = -1;

  for (let m = 0; m < options.measures; m++) {
    const written: WrittenNote[] = [];
    const active = new Map<number, Alteration>(); // altérations accidentelles en cours dans la mesure

    for (let n = 0; n < options.notesPerMeasure; n++) {
      // Revenir de temps en temps sur une note déjà altérée dans la mesure, pour faire
      // travailler l'altération qui se prolonge et le bécarre.
      const touched = [...active.keys()];
      let pos: number;
      if (options.accidentals && touched.length > 0 && rng() < 0.4 * density) {
        pos = pick(touched, rng);
      } else {
        do {
          pos = low + Math.floor(rng() * (high - low + 1));
        } while (pos === previous);
      }
      previous = pos;

      const { letter, octave } = fromStaffIndex(pos);
      let accidental: AccidentalSign | null = null;

      if (options.accidentals) {
        const current = active.get(pos) ?? keyAlteration(key, letter);
        // Une note déjà altérée dans la mesure reste un bon exercice de bécarre : pas de réduction.
        const d = active.has(pos) ? 1 : density;
        const r = rng();
        if (current !== 0) {
          // Note altérée (armure ou mesure) : bécarre, inverse, ou altération conservée.
          if (r < 0.3 * d) accidental = 'natural';
          else if (r < 0.45 * d) accidental = current === 1 ? 'flat' : 'sharp';
        } else if (r < 0.2 * d) {
          accidental = 'sharp';
        } else if (r < 0.4 * d) {
          accidental = 'flat';
        }

        if ((accidental === 'sharp' || accidental === 'flat') && isUnusual(letter, SIGN_VALUE[accidental])) {
          const other: AccidentalSign = accidental === 'sharp' ? 'flat' : 'sharp';
          accidental = SIGN_VALUE[other] === current ? null : other;
        }
        if (accidental) active.set(pos, SIGN_VALUE[accidental]);
      }

      written.push({ letter, octave, accidental });
    }
    measures.push(resolveMeasure(written, key));
  }
  return measures;
}
