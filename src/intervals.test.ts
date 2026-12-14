import { describe, expect, it } from 'vitest';
import {
  explainInterval, generateInterval, intervalBetween, intervalName, qualitiesFor, referenceSemitones, tonesText,
  type IntervalLevel, type Presentation,
} from './intervals';
import { CLEF_RANGE, resolveMeasure, staffIndex, type WrittenNote } from './music';

const note = (letter: WrittenNote['letter'], octave: number, accidental: WrittenNote['accidental'] = null) =>
  resolveMeasure([{ letter, octave, accidental }])[0];

const name = (a: ReturnType<typeof note>, b: ReturnType<typeof note>) => {
  const interval = intervalBetween(a, b);
  return interval && intervalName(interval);
};

function seeded(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('intervalBetween', () => {
  it('nomme les intervalles entre notes naturelles', () => {
    expect(name(note('C', 4), note('E', 4))).toBe('tierce majeure');
    expect(name(note('E', 4), note('G', 4))).toBe('tierce mineure');
    expect(name(note('E', 4), note('F', 4))).toBe('seconde mineure');
    expect(name(note('C', 4), note('D', 4))).toBe('seconde majeure');
    expect(name(note('C', 4), note('F', 4))).toBe('quarte juste');
    expect(name(note('F', 4), note('B', 4))).toBe('quarte augmentée');
    expect(name(note('B', 4), note('F', 5))).toBe('quinte diminuée');
    expect(name(note('D', 4), note('A', 4))).toBe('quinte juste');
    expect(name(note('E', 4), note('C', 5))).toBe('sixte mineure');
    expect(name(note('C', 4), note('B', 4))).toBe('septième majeure');
    expect(name(note('G', 3), note('G', 4))).toBe('octave juste');
  });

  it('tient compte des altérations', () => {
    expect(name(note('C', 4), note('E', 4, 'flat'))).toBe('tierce mineure');
    expect(name(note('C', 4, 'sharp'), note('E', 4, 'flat'))).toBe('tierce diminuée');
    expect(name(note('C', 4), note('G', 4, 'sharp'))).toBe('quinte augmentée');
    expect(name(note('C', 4, 'sharp'), note('B', 4, 'flat'))).toBe('septième diminuée');
    expect(name(note('E', 4, 'flat'), note('E', 5))).toBe('octave augmentée');
  });

  it("ne dépend pas de l'ordre des notes", () => {
    expect(name(note('A', 4), note('C', 4))).toBe('sixte majeure');
  });

  it('écarte les intervalles hors exercice', () => {
    expect(intervalBetween(note('C', 4), note('C', 4))).toBeNull(); // unisson
    expect(intervalBetween(note('C', 4), note('D', 5))).toBeNull(); // neuvième
    expect(intervalBetween(note('C', 4, 'flat'), note('E', 4, 'sharp'))).toBeNull(); // doublement augmentée
  });

  it('compte les demi-tons', () => {
    expect(intervalBetween(note('C', 4), note('G', 4))?.semitones).toBe(7);
  });
});

describe('textes', () => {
  it('propose les qualités selon le nombre', () => {
    expect(qualitiesFor(5)).toEqual(['dim', 'perfect', 'aug']);
    expect(qualitiesFor(3)).toEqual(['dim', 'min', 'maj', 'aug']);
  });

  it('exprime les demi-tons en tons', () => {
    expect(tonesText(1)).toBe('½ ton');
    expect(tonesText(2)).toBe('1 ton');
    expect(tonesText(3)).toBe('1 ton et demi');
    expect(tonesText(4)).toBe('2 tons');
    expect(tonesText(7)).toBe('3 tons et demi');
  });
});

describe('generateInterval', () => {
  const levels: IntervalLevel[] = ['number', 'quality', 'accidentals'];
  const presentations: Presentation[] = ['ascending', 'descending', 'harmonic'];

  it('reste dans la tessiture, de la seconde à l’octave', () => {
    for (const clef of ['treble', 'bass'] as const) {
      const { low, high } = CLEF_RANGE[clef];
      for (let seed = 1; seed <= 300; seed++) {
        const level = levels[seed % 3];
        const exercise = generateInterval(clef, level, presentations[seed % 3], seeded(seed));
        expect(exercise.interval.number).toBeGreaterThanOrEqual(2);
        expect(exercise.interval.number).toBeLessThanOrEqual(8);
        for (const n of exercise.notes) {
          const pos = staffIndex(n.letter, n.octave);
          expect(pos).toBeGreaterThanOrEqual(low);
          expect(pos).toBeLessThanOrEqual(high);
        }
        expect(intervalBetween(...exercise.notes)).toEqual(exercise.interval);
      }
    }
  });

  it("n'altère les notes qu'au niveau « altérations »", () => {
    const accidentals = (level: IntervalLevel) => Array.from({ length: 300 }, (_, i) =>
      generateInterval('treble', level, 'harmonic', seeded(i + 1)).notes).flat()
      .filter((n) => n.accidental !== null).length;
    expect(accidentals('number')).toBe(0);
    expect(accidentals('quality')).toBe(0);
    expect(accidentals('accidentals')).toBeGreaterThan(0);
  });

  it("joue la note aiguë en premier quand l'intervalle est descendant", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const [first, second] = generateInterval('treble', 'quality', 'descending', seeded(seed)).notes;
      expect(staffIndex(first.letter, first.octave)).toBeGreaterThan(staffIndex(second.letter, second.octave));
    }
  });

  it('ne propose jamais deux notes qui sonnent pareil', () => {
    for (let seed = 1; seed <= 500; seed++) {
      expect(generateInterval('treble', 'accidentals', 'harmonic', seeded(seed)).interval.semitones).toBeGreaterThan(0);
    }
  });

  it('produit des intervalles augmentés et diminués avec les altérations', () => {
    const qualities = new Set(Array.from({ length: 500 }, (_, i) =>
      generateInterval('treble', 'accidentals', 'ascending', seeded(i + 1)).interval.quality));
    expect(qualities).toEqual(new Set(['dim', 'min', 'maj', 'perfect', 'aug']));
  });
});

describe('explainInterval', () => {
  it('compte les noms de notes et les tons entre notes naturelles', () => {
    const e = explainInterval([note('F', 4), note('A', 4)])!;
    expect(e.degrees).toEqual(['F', 'G', 'A']);
    expect(e.steps).toEqual([2, 2]);
    expect(intervalName(e.natural)).toBe('tierce majeure');
    expect(e.adjustments).toEqual([]);
  });

  it('repère les demi-tons Mi–Fa et Si–Do, y compris en passant l’octave', () => {
    const e = explainInterval([note('A', 4), note('E', 5)])!;
    expect(e.degrees).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(e.steps).toEqual([2, 1, 2, 2]);
  });

  it("explique l'effet de chaque altération", () => {
    const e = explainInterval([note('C', 4, 'sharp'), note('E', 4, 'flat')])!;
    expect(intervalName(e.natural)).toBe('tierce majeure');
    expect(e.adjustments.map((a) => [a.position, a.effect])).toEqual([['low', -1], ['high', -1]]);
    expect(intervalName(e.interval)).toBe('tierce diminuée');
    expect(e.natural.semitones + e.adjustments.reduce((sum, a) => sum + a.effect, 0)).toBe(e.interval.semitones);
  });

  it("range les notes de la grave à l'aiguë même si l'intervalle descend", () => {
    const e = explainInterval([note('G', 5), note('B', 4, 'flat')])!;
    expect(e.low.letter).toBe('B');
    expect(e.high.letter).toBe('G');
    expect(e.adjustments).toEqual([expect.objectContaining({ position: 'low', effect: 1 })]);
    expect(intervalName(e.interval)).toBe('sixte majeure');
  });

  it("vérifie l'égalité naturel + altérations = intervalle sur des exercices tirés au hasard", () => {
    for (let seed = 1; seed <= 300; seed++) {
      const { notes, interval } = generateInterval('treble', 'accidentals', 'descending', seeded(seed));
      const e = explainInterval(notes)!;
      const total = e.steps.reduce((a, b) => a + b, 0) + e.adjustments.reduce((a, b) => a + b.effect, 0);
      expect(total).toBe(interval.semitones);
      expect(e.degrees).toHaveLength(interval.number);
    }
  });

  it('donne les références majeure / mineure / juste', () => {
    expect(referenceSemitones(3)).toEqual({ major: 4, minor: 3 });
    expect(referenceSemitones(5)).toEqual({ major: 7, minor: null });
  });
});
