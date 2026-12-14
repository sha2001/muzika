import { describe, expect, it } from 'vitest';
import { CLEF_RANGE, KEY_SIGNATURES, staffIndex } from './music';
import {
  SCALE_TYPES, buildScale, generateScale, scaleName, scaleNoteName, scaleSummary, tonicFor,
  type ScaleType,
} from './scales';

const names = (notes: ReturnType<typeof buildScale>) => notes.map(scaleNoteName).join(' ');

function seeded(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('buildScale', () => {
  it('construit les gammes majeures', () => {
    expect(names(buildScale({ letter: 'C', alteration: 0 }, 'major', 4))).toBe('Do Ré Mi Fa Sol La Si Do');
    expect(names(buildScale({ letter: 'D', alteration: 0 }, 'major', 4))).toBe('Ré Mi Fa♯ Sol La Si Do♯ Ré');
    expect(names(buildScale({ letter: 'B', alteration: -1 }, 'major', 3))).toBe('Si♭ Do Ré Mi♭ Fa Sol La Si♭');
  });

  it('construit les trois gammes mineures', () => {
    const a = { letter: 'A', alteration: 0 } as const;
    expect(names(buildScale(a, 'natural-minor', 4))).toBe('La Si Do Ré Mi Fa Sol La');
    expect(names(buildScale(a, 'harmonic-minor', 4))).toBe('La Si Do Ré Mi Fa Sol♯ La');
    expect(names(buildScale(a, 'melodic-minor', 4))).toBe('La Si Do Ré Mi Fa♯ Sol♯ La');
    expect(names(buildScale({ letter: 'C', alteration: 0 }, 'harmonic-minor', 4))).toBe('Do Ré Mi♭ Fa Sol La♭ Si Do');
  });

  it("monte d'une octave exactement", () => {
    const scale = buildScale({ letter: 'F', alteration: 1 }, 'major', 4);
    expect(scale[7].midi - scale[0].midi).toBe(12);
    expect(scale[7].octave).toBe(5);
  });
});

describe('tonicFor', () => {
  it('donne la tonique majeure et la relative mineure de chaque armure', () => {
    expect(scaleNoteName(tonicFor(3, 'major'))).toBe('La');
    expect(scaleNoteName(tonicFor(3, 'natural-minor'))).toBe('Fa♯');
    expect(scaleNoteName(tonicFor(-3, 'harmonic-minor'))).toBe('Do');
    expect(scaleNoteName(tonicFor(-7, 'major'))).toBe('Do♭');
    expect(scaleNoteName(tonicFor(7, 'natural-minor'))).toBe('La♯');
  });

  it("retrouve l'armure dans les altérations de la gamme majeure et mineure naturelle", () => {
    for (const key of KEY_SIGNATURES) {
      for (const type of ['major', 'natural-minor'] as ScaleType[]) {
        const scale = buildScale(tonicFor(key, type), type, 4);
        const sharps = scale.slice(0, 7).filter((n) => n.alteration === 1).length;
        const flats = scale.slice(0, 7).filter((n) => n.alteration === -1).length;
        expect(sharps - flats).toBe(key);
      }
    }
  });
});

describe('scaleSummary', () => {
  it("cite l'armure et les degrés haussés", () => {
    const exercise = { key: 2, type: 'harmonic-minor' as const, tonic: tonicFor(2, 'harmonic-minor'), notes: [] as never[] };
    const notes = buildScale(exercise.tonic, exercise.type, 3);
    expect(scaleName(exercise)).toBe('Si mineur harmonique');
    expect(scaleSummary({ ...exercise, notes })).toEqual({ keyNotes: ['Fa♯', 'Do♯'], raised: ['La♯'] });
  });
});

describe('generateScale', () => {
  it('respecte les types, le nombre d’altérations et la tessiture, sans double altération', () => {
    for (const clef of ['treble', 'bass'] as const) {
      const { low, high } = CLEF_RANGE[clef];
      for (let seed = 1; seed <= 300; seed++) {
        const types = [SCALE_TYPES[seed % 4]];
        const exercise = generateScale(clef, types, 4, null, seeded(seed));
        expect(types).toContain(exercise.type);
        expect(Math.abs(exercise.key)).toBeLessThanOrEqual(4);
        expect(exercise.notes).toHaveLength(8);
        for (const n of exercise.notes) {
          expect(Math.abs(n.alteration)).toBeLessThanOrEqual(1);
          expect(staffIndex(n.letter, n.octave)).toBeGreaterThanOrEqual(low);
          expect(staffIndex(n.letter, n.octave)).toBeLessThanOrEqual(high);
        }
      }
    }
  });

  it('écarte les mineures harmoniques à 5 dièses ou plus, qui demanderaient un double dièse', () => {
    for (let seed = 1; seed <= 300; seed++) {
      expect(generateScale('treble', ['harmonic-minor'], 7, null, seeded(seed)).key).toBeLessThan(5);
    }
  });

  it('ne répète pas la même gamme, sauf si elle est la seule possible', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const next = generateScale('treble', ['major'], 1, { key: 0, type: 'major' }, seeded(seed));
      expect(next.key).not.toBe(0);
    }
    expect(generateScale('treble', ['major'], 0, { key: 0, type: 'major' }).key).toBe(0);
  });
});
