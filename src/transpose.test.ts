import { describe, expect, it } from 'vitest';
import { MELODY_RANGE } from './melody';
import { staffIndex } from './music';
import {
  TRANSPOSITION_INTERVALS as I, countedLetters, generateTransposition, intervalText, tonalityName, transposeKey,
  transposePitch, writeInKey, type TranspositionOptions,
} from './transpose';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

describe('transposePitch', () => {
  it('avance la lettre et la hauteur réelle', () => {
    // Ré4 une quarte juste plus haut → Sol4
    expect(transposePitch({ letter: 'D', octave: 4, midi: 62 }, I.P4, 1)).toMatchObject({ letter: 'G', octave: 4, midi: 67, alteration: 0 });
    // Si3 une seconde majeure plus haut → Do♯4
    expect(transposePitch({ letter: 'B', octave: 3, midi: 59 }, I.M2, 1)).toMatchObject({ letter: 'C', octave: 4, midi: 61, alteration: 1 });
    // Do4 une tierce majeure plus bas → La♭3
    expect(transposePitch({ letter: 'C', octave: 4, midi: 60 }, I.M3, -1)).toMatchObject({ letter: 'A', octave: 3, midi: 56, alteration: -1 });
  });
});

describe('transposeKey', () => {
  it('donne l’armure de la nouvelle tonalité', () => {
    expect(transposeKey(1, 'major', I.P4, 1)).toBe(0); // Sol majeur → Do majeur
    expect(transposeKey(0, 'major', I.M2, 1)).toBe(2); // Do → Ré majeur
    expect(transposeKey(0, 'minor', I.m3, 1)).toBe(-3); // La mineur → Do mineur
    expect(transposeKey(-1, 'minor', I.P5, -1)).toBe(-2); // Ré mineur → Sol mineur
    expect(transposeKey(5, 'major', I.m2, 1)).toBe(0); // Si → Do majeur
    expect(transposeKey(7, 'major', I.M2, 1)).toBe(null); // Do♯ → Ré♯ majeur : 9 dièses
  });
});

describe('writeInKey', () => {
  it('n’écrit un signe que si l’armure ou la mesure ne donnent pas déjà l’altération', () => {
    // Ré majeur : Fa♯ sans signe, Do♮ avec un bécarre, puis Do♮ encore sans signe dans la mesure.
    const [measure] = writeInKey([[
      { letter: 'F', octave: 4, alteration: 1 },
      { letter: 'C', octave: 5, alteration: 0 },
      { letter: 'C', octave: 5, alteration: 0 },
      { letter: 'C', octave: 5, alteration: 1 },
    ]], 2);
    expect(measure.map((n) => n.accidental)).toEqual([null, 'natural', null, 'sharp']);
    expect(measure.map((n) => n.alteration)).toEqual([1, 0, 0, 1]);
  });
});

describe('countedLetters', () => {
  it('compte les notes de l’intervalle, la note de départ comprise', () => {
    expect(countedLetters('D', 4, 1)).toEqual(['D', 'E', 'F', 'G']);
    expect(countedLetters('C', 3, -1)).toEqual(['C', 'B', 'A']);
  });
});

describe('noms', () => {
  it('décrit l’intervalle et la tonalité', () => {
    expect(intervalText(I.P4, 1)).toBe('une quarte juste plus haut');
    expect(intervalText(I.m3, -1)).toBe('une tierce mineure plus bas');
    expect(tonalityName(4, 'minor')).toBe('Do♯ mineur');
  });
});

describe('generateTransposition', () => {
  const options: TranspositionOptions = {
    clef: 'treble',
    keys: [-2, -1, 0, 1, 2].flatMap((key) => [{ key, mode: 'major' as const }, { key, mode: 'minor' as const }]),
    intervals: 'all',
    directions: [1, -1],
    maxTargetKey: 4,
  };

  it('déplace chaque note du même intervalle et garde les degrés', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const t = generateTransposition({ ...options, clef: seed % 2 ? 'treble' : 'bass' }, null, seeded(seed));
      const source = t.measures.flat();
      const target = t.target.flat();
      expect(target).toHaveLength(8);
      expect(Math.abs(t.targetKey)).toBeLessThanOrEqual(4);
      target.forEach((note, i) => {
        expect(note.midi - source[i].midi).toBe(t.direction * t.interval.semitones);
        expect(staffIndex(note.letter, note.octave) - staffIndex(source[i].letter, source[i].octave))
          .toBe(t.direction * (t.interval.number - 1));
        expect(Math.abs(note.alteration)).toBeLessThanOrEqual(1);
      });
    }
  });

  it('reste sur la portée, avec au plus une ligne supplémentaire', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const clef = seed % 2 ? 'treble' : 'bass';
      const t = generateTransposition({ ...options, clef }, null, seeded(seed));
      for (const note of t.target.flat()) {
        const pos = staffIndex(note.letter, note.octave);
        expect(pos).toBeGreaterThanOrEqual(MELODY_RANGE[clef].low);
        expect(pos).toBeLessThanOrEqual(MELODY_RANGE[clef].high);
      }
    }
  });

  it('respecte le sens et les intervalles choisis', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const t = generateTransposition({ ...options, intervals: 'fourths', directions: [-1] }, null, seeded(seed));
      expect(t.direction).toBe(-1);
      expect([4, 5]).toContain(t.interval.number);
    }
  });

  it('en mineur, la sensible reste haussée après transposition', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const t = generateTransposition({ ...options, keys: [{ key: -3, mode: 'minor' }] }, null, seeded(seed));
      const source = t.measures.flat();
      t.target.flat().forEach((note, i) => {
        // Si♮ (sensible de Do mineur) → sensible de la nouvelle tonalité, à ½ ton sous la tonique
        if (source[i].letter === 'B') expect(source[i].alteration).toBe(0);
        expect(note.midi - source[i].midi).toBe(t.direction * t.interval.semitones);
      });
    }
  });
});
