import { describe, expect, it } from 'vitest';
import { staffIndex } from './music';
import {
  CADENCE_TYPES, CHORD_RANGE, generateProgression, rootOf,
  type CadenceType, type ProgressionOptions,
} from './progressions';

function seeded(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const KEYS: ProgressionOptions['keys'] = [-4, -3, -2, -1, 0, 1, 2, 3, 4].flatMap((key) => [
  { key, mode: 'major' as const }, { key, mode: 'minor' as const },
]);

/** Intervalles (demi-tons) de la fondamentale vers la tierce et la quinte. */
function quality(chord: ReturnType<typeof generateProgression>['chords'][number]): [number, number] {
  const root = rootOf(chord).midi;
  const others = chord.notes.map((n) => (((n.midi - root) % 12) + 12) % 12).filter((x) => x !== 0).sort((a, b) => a - b);
  return [others[0], others[1]];
}

describe('generateProgression', () => {
  it('écrit quatre accords de trois sons, dans la portée, qui commencent par I', () => {
    for (let seed = 1; seed <= 400; seed++) {
      const p = generateProgression({ keys: KEYS, types: CADENCE_TYPES }, seeded(seed));
      expect(p.chords).toHaveLength(4);
      expect(p.measures.map((m) => m.length)).toEqual([2, 2]);
      expect(p.chords[0].degree).toBe(0);
      expect(p.chords[0].inversion).toBe(0);
      for (const chord of p.chords) {
        expect(chord.notes).toHaveLength(3);
        const indices = chord.notes.map((n) => staffIndex(n.letter, n.octave));
        expect(indices[0]).toBeGreaterThanOrEqual(CHORD_RANGE.low);
        expect(indices[2]).toBeLessThanOrEqual(CHORD_RANGE.high);
        expect(indices[1] - indices[0]).toBeGreaterThanOrEqual(2);
        expect(indices[2] - indices[1]).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('forme la bonne cadence avec les deux derniers accords', () => {
    const expected: Record<CadenceType, (a: number, b: number) => boolean> = {
      perfect: (a, b) => a === 4 && b === 0,
      imperfect: (a, b) => a === 4 && b === 0,
      half: (_, b) => b === 4,
      plagal: (a, b) => a === 3 && b === 0,
      deceptive: (a, b) => a === 4 && b === 5,
    };
    for (const type of CADENCE_TYPES) {
      for (let seed = 1; seed <= 200; seed++) {
        const p = generateProgression({ keys: KEYS, types: [type] }, seeded(seed));
        const [x, y] = p.chords.slice(2);
        expect(p.type).toBe(type);
        expect(expected[type](x.degree, y.degree)).toBe(true);
        if (type === 'perfect') expect([x.inversion, y.inversion]).toEqual([0, 0]);
        if (type === 'imperfect') expect(x.inversion + y.inversion).toBe(1); // V⁶ – I ou V – I⁶
        if (type !== 'imperfect') expect(y.inversion).toBe(0);
        if (p.mode === 'minor') expect(p.chords.some((c) => c.degree === 1)).toBe(false); // pas de II diminué
      }
    }
  });

  it('donne des accords parfaits majeurs ou mineurs, avec un V majeur en mineur', () => {
    for (let seed = 1; seed <= 400; seed++) {
      const p = generateProgression({ keys: KEYS, types: CADENCE_TYPES }, seeded(seed));
      for (const chord of p.chords) {
        const [third, fifth] = quality(chord);
        expect(fifth).toBe(7);
        expect([3, 4]).toContain(third);
        if (chord.degree === 4) expect(third).toBe(4);
        if (chord.degree === 0) expect(third).toBe(p.mode === 'major' ? 4 : 3);
      }
    }
  });

  it('écrit la sensible haussée en mineur', () => {
    let seen = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const p = generateProgression({ keys: [{ key: -3, mode: 'minor' }], types: ['perfect'] }, seeded(seed));
      const fifth = p.chords[2];
      const leading = fifth.notes.find((n) => n.letter === 'B')!; // Do mineur : Si♮
      expect(leading.alteration).toBe(0);
      expect(leading.accidental === 'natural' || leading.source === 'measure').toBe(true);
      seen++;
    }
    expect(seen).toBe(200);
  });
});
