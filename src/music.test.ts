import { describe, expect, it } from 'vitest';
import {
  CLEF_BOTTOM_LINE, CLEF_RANGE, DEFAULT_OPTIONS, KEY_SIGNATURES, generateExercise, keyAlteration, keySignatureLabel, noteName,
  resolveMeasure, staffIndex, type WrittenNote,
} from './music';

const n = (letter: WrittenNote['letter'], octave: number, accidental: WrittenNote['accidental'] = null): WrittenNote =>
  ({ letter, octave, accidental });

/** Générateur pseudo-aléatoire déterministe (mulberry32). */
function seeded(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('resolveMeasure', () => {
  it('calcule la touche des notes altérées', () => {
    const [cSharp, dFlat, bFlat] = resolveMeasure([n('C', 4, 'sharp'), n('D', 4, 'flat'), n('B', 3, 'flat')]);
    expect(cSharp.pitchClass).toBe(1);
    expect(dFlat.pitchClass).toBe(1);
    expect(bFlat.pitchClass).toBe(10);
    expect(noteName(cSharp)).toBe('Do♯');
    expect(noteName(dFlat)).toBe('Ré♭');
  });

  it("prolonge l'altération jusqu'à la fin de la mesure", () => {
    const notes = resolveMeasure([n('F', 4, 'sharp'), n('G', 4), n('F', 4)]);
    expect(notes.map((x) => x.pitchClass)).toEqual([6, 7, 6]);
    expect(notes[2].alteration).toBe(1);
  });

  it("n'applique pas l'altération à une autre octave", () => {
    const notes = resolveMeasure([n('F', 4, 'sharp'), n('F', 5)]);
    expect(notes.map((x) => x.pitchClass)).toEqual([6, 5]);
  });

  it("annule l'altération avec un bécarre", () => {
    const notes = resolveMeasure([n('B', 4, 'flat'), n('B', 4, 'natural'), n('B', 4)]);
    expect(notes.map((x) => x.pitchClass)).toEqual([10, 11, 11]);
  });

  it('calcule la hauteur MIDI réelle', () => {
    const [c4, a4, bSharp] = resolveMeasure([n('C', 4), n('A', 4), n('B', 3, 'sharp')]);
    expect(c4.midi).toBe(60);
    expect(a4.midi).toBe(69);
    expect(bSharp.midi).toBe(60);
  });
});

describe('armures', () => {
  it("donne les dièses et les bémols dans l'ordre", () => {
    expect(keyAlteration(1, 'F')).toBe(1);
    expect(keyAlteration(1, 'C')).toBe(0);
    expect(keyAlteration(2, 'C')).toBe(1);
    expect(keyAlteration(-1, 'B')).toBe(-1);
    expect(keyAlteration(-1, 'E')).toBe(0);
    expect(keyAlteration(-3, 'A')).toBe(-1);
    expect(keyAlteration(7, 'B')).toBe(1);
    expect(keyAlteration(-7, 'F')).toBe(-1);
  });

  it('nomme les tonalités', () => {
    expect(keySignatureLabel(0)).toBe('Sans altération — Do majeur / La mineur');
    expect(keySignatureLabel(2)).toBe('2♯ — Ré majeur / Si mineur');
    expect(keySignatureLabel(-3)).toBe('3♭ — Mi♭ majeur / Do mineur');
  });

  it("applique l'armure à toutes les octaves", () => {
    const notes = resolveMeasure([n('F', 4), n('F', 5), n('G', 4)], 1);
    expect(notes.map((x) => x.pitchClass)).toEqual([6, 6, 7]);
    expect(notes.map((x) => x.source)).toEqual(['key', 'key', 'none']);
  });

  it("annule l'armure avec un bécarre, jusqu'à la fin de la mesure et pour cette octave seulement", () => {
    const notes = resolveMeasure([n('B', 4, 'natural'), n('B', 4), n('B', 3)], -1);
    expect(notes.map((x) => x.pitchClass)).toEqual([11, 11, 10]);
    expect(notes[0].cancels).toBe('key');
    expect(notes.map((x) => x.source)).toEqual(['written', 'measure', 'key']);
  });

  it("remplace l'armure par une altération accidentelle", () => {
    const notes = resolveMeasure([n('F', 4, 'flat'), n('F', 4)], 1);
    expect(notes.map((x) => x.pitchClass)).toEqual([4, 4]);
    expect(notes[1].source).toBe('measure');
  });

  it('indique quel signe un bécarre annule', () => {
    const notes = resolveMeasure([n('C', 5, 'sharp'), n('C', 5, 'natural')], 0);
    expect(notes[1].cancels).toBe('measure');
  });
});

describe('generateExercise', () => {
  const runs = Array.from({ length: 300 }, (_, i) => generateExercise(DEFAULT_OPTIONS, seeded(i + 1)));

  it('produit 2 mesures de 4 notes dans la tessiture de la clé', () => {
    const { low, high } = CLEF_RANGE.treble;
    for (const measures of runs) {
      expect(measures).toHaveLength(2);
      for (const measure of measures) {
        expect(measure).toHaveLength(4);
        for (const note of measure) {
          const pos = staffIndex(note.letter, note.octave);
          expect(pos).toBeGreaterThanOrEqual(low);
          expect(pos).toBeLessThanOrEqual(high);
        }
      }
    }
  });

  it('respecte le nombre de mesures demandé', () => {
    for (const count of [1, 3, 8]) {
      const measures = generateExercise({ ...DEFAULT_OPTIONS, measures: count }, seeded(count));
      expect(measures).toHaveLength(count);
      measures.forEach((measure) => expect(measure).toHaveLength(4));
    }
  });

  it("n'écrit pas Mi♯, Si♯, Do♭ ni Fa♭ en altération accidentelle", () => {
    for (const note of runs.flat(2)) {
      if (note.source !== 'written') continue;
      expect(['Mi♯', 'Si♯', 'Do♭', 'Fa♭']).not.toContain(noteName(note));
    }
  });

  it("n'écrit un bécarre que pour annuler une altération", () => {
    for (const key of KEY_SIGNATURES) {
      for (let seed = 1; seed <= 50; seed++) {
        for (const measure of generateExercise({ ...DEFAULT_OPTIONS, keySignature: key }, seeded(seed))) {
          measure.forEach((note, i) => {
            if (note.accidental !== 'natural') return;
            const pos = staffIndex(note.letter, note.octave);
            const before = measure.slice(0, i).filter((x) => staffIndex(x.letter, x.octave) === pos);
            expect(before.at(-1)?.alteration ?? keyAlteration(key, note.letter)).not.toBe(0);
            expect(note.cancels).not.toBeNull();
          });
        }
      }
    }
  });

  it('utilise dièses, bémols, bécarres et altérations prolongées', () => {
    const notes = runs.flat(2);
    expect(notes.some((x) => x.accidental === 'sharp')).toBe(true);
    expect(notes.some((x) => x.accidental === 'flat')).toBe(true);
    expect(notes.some((x) => x.accidental === 'natural')).toBe(true);
    expect(notes.some((x) => x.accidental === null && x.alteration !== 0)).toBe(true);
  });

  it("écrit moins d'altérations accidentelles quand l'armure est chargée", () => {
    const rate = (key: number) => {
      const all = Array.from({ length: 1000 }, (_, i) =>
        generateExercise({ ...DEFAULT_OPTIONS, keySignature: key }, seeded(i + 1))).flat(2);
      return all.filter((x) => x.accidental).length / all.length;
    };
    const [none, two, sevenSharps, sevenFlats] = [rate(0), rate(2), rate(7), rate(-7)];
    expect(none).toBeGreaterThan(0.33);
    expect(two).toBeLessThan(none);
    expect(sevenSharps).toBeLessThan(0.27);
    expect(sevenFlats).toBeLessThan(0.27);
    expect(sevenFlats).toBeGreaterThan(0.15);
  });

  it("n'altère aucune note quand les altérations sont désactivées", () => {
    const measures = generateExercise({ ...DEFAULT_OPTIONS, accidentals: false, clef: 'bass' }, seeded(42));
    const { low, high } = CLEF_RANGE.bass;
    for (const note of measures.flat()) {
      expect(note.accidental).toBeNull();
      expect(note.alteration).toBe(0);
      const pos = staffIndex(note.letter, note.octave);
      expect(pos).toBeGreaterThanOrEqual(low);
      expect(pos).toBeLessThanOrEqual(high);
    }
  });
});

describe('clés d’ut', () => {
  it('place le Do central sur la ligne de la clé', () => {
    const c4 = staffIndex('C', 4);
    expect(c4 - CLEF_BOTTOM_LINE.soprano).toBe(0); // 1re ligne
    expect(c4 - CLEF_BOTTOM_LINE.alto).toBe(4); // 3e ligne
    expect(c4 - CLEF_BOTTOM_LINE.tenor).toBe(6); // 4e ligne
  });

  it('garde les plages des clés de sol et de fa', () => {
    expect(CLEF_RANGE.treble).toEqual({ low: staffIndex('A', 3), high: staffIndex('C', 6) });
    expect(CLEF_RANGE.bass).toEqual({ low: staffIndex('C', 2), high: staffIndex('E', 4) });
    expect(CLEF_RANGE.alto).toEqual({ low: staffIndex('B', 2), high: staffIndex('D', 5) });
    expect(CLEF_RANGE.tenor).toEqual({ low: staffIndex('G', 2), high: staffIndex('B', 4) });
    expect(CLEF_RANGE.soprano).toEqual({ low: staffIndex('F', 3), high: staffIndex('A', 5) });
  });

  it('génère des notes dans la plage de chaque clé d’ut', () => {
    for (const clef of ['soprano', 'alto', 'tenor'] as const) {
      const { low, high } = CLEF_RANGE[clef];
      for (let i = 0; i < 50; i++) {
        for (const note of generateExercise({ ...DEFAULT_OPTIONS, clef }).flat()) {
          const pos = staffIndex(note.letter, note.octave);
          expect(pos).toBeGreaterThanOrEqual(low);
          expect(pos).toBeLessThanOrEqual(high);
        }
      }
    }
  });
});
