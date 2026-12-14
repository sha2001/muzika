import { describe, expect, it } from 'vitest';
import {
  MELODY_RANGE, NOTES_PER_MEASURE, generateDictation, scaleDegree, stepLabel, stepWords,
  type DictationOptions, type Motion,
} from './melody';
import { noteName, staffIndex, type Clef } from './music';

function seeded(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ALL_KEYS: DictationOptions['keys'] = [-3, -2, -1, 0, 1, 2, 3].flatMap((key) => [
  { key, mode: 'major' as const }, { key, mode: 'minor' as const },
]);

describe('generateDictation', () => {
  it('écrit une mélodie de la bonne longueur, dans la portée, de la tonique à la tonique', () => {
    for (const clef of ['treble', 'bass'] as Clef[]) {
      for (const motion of ['steps', 'thirds', 'leaps'] as Motion[]) {
        for (let seed = 1; seed <= 150; seed++) {
          const measures = 2 + (seed % 3);
          const d = generateDictation({ clef, keys: ALL_KEYS, motion, measures }, seeded(seed));
          expect(d.measures).toHaveLength(measures);
          d.measures.forEach((m) => expect(m).toHaveLength(NOTES_PER_MEASURE));
          expect(d.degrees).toHaveLength(measures * NOTES_PER_MEASURE);
          expect(scaleDegree(d.degrees[d.degrees.length - 1])).toBe(0);
          expect([0, 2, 4]).toContain(d.degrees[0]);
          const range = MELODY_RANGE[clef];
          for (const note of d.measures.flat()) {
            const index = staffIndex(note.letter, note.octave);
            expect(index).toBeGreaterThanOrEqual(range.low);
            expect(index).toBeLessThanOrEqual(range.high);
          }
        }
      }
    }
  });

  it('respecte le mouvement choisi', () => {
    const max: Record<Motion, number> = { steps: 1, thirds: 2, leaps: 7 };
    for (const motion of ['steps', 'thirds', 'leaps'] as Motion[]) {
      for (let seed = 1; seed <= 200; seed++) {
        const { degrees } = generateDictation({ clef: 'treble', keys: ALL_KEYS, motion, measures: 2 }, seeded(seed));
        for (let i = 1; i < degrees.length; i++) {
          const step = Math.abs(degrees[i] - degrees[i - 1]);
          expect(step).toBeLessThanOrEqual(max[motion]);
          expect([5, 6]).not.toContain(step); // ni sixte ni septième
        }
      }
    }
  });

  it('évite le triton et la seconde augmentée', () => {
    for (let seed = 1; seed <= 400; seed++) {
      const d = generateDictation({ clef: 'treble', keys: ALL_KEYS, motion: 'leaps', measures: 3 }, seeded(seed));
      const notes = d.measures.flat();
      for (let i = 1; i < notes.length; i++) {
        const semitones = Math.abs(notes[i].midi - notes[i - 1].midi);
        const steps = Math.abs(d.degrees[i] - d.degrees[i - 1]);
        if (steps === 3 || steps === 4) expect(semitones).not.toBe(6);
        if (steps === 1) expect(semitones).toBeLessThanOrEqual(2);
      }
    }
  });

  it('hausse la sensible en mineur, avec le signe une seule fois par mesure', () => {
    let seen = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const d = generateDictation({ clef: 'treble', keys: [{ key: 0, mode: 'minor' }], motion: 'steps', measures: 2 }, seeded(seed));
      for (const measure of d.measures) {
        const sharps = measure.filter((n) => n.letter === 'G');
        sharps.forEach((n) => expect(n.alteration).toBe(1)); // La mineur : Sol♯
        const byOctave = new Map<number, number>();
        sharps.forEach((n) => byOctave.set(n.octave, (byOctave.get(n.octave) ?? 0) + (n.accidental ? 1 : 0)));
        byOctave.forEach((count) => expect(count).toBe(1));
        seen += sharps.length;
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('écrit un bécarre pour hausser la sensible quand l’armure la baisse (Do mineur : Si♮)', () => {
    let seen = false;
    for (let seed = 1; seed <= 300 && !seen; seed++) {
      const d = generateDictation({ clef: 'treble', keys: [{ key: -3, mode: 'minor' }], motion: 'steps', measures: 2 }, seeded(seed));
      const leading = d.measures.flat().filter((n) => n.letter === 'B');
      leading.forEach((n) => expect(noteName(n)).toBe('Si'));
      seen = leading.some((n) => n.accidental === 'natural');
    }
    expect(seen).toBe(true);
  });
});

describe('libellés', () => {
  it('décrit le mouvement entre deux notes', () => {
    expect(stepLabel(0, 1)).toBe('↗ 2de');
    expect(stepLabel(4, 0)).toBe('↘ 5te');
    expect(stepLabel(2, 2)).toBe('=');
    expect(stepWords(0, 2)).toBe("monte d'une tierce");
    expect(stepWords(7, 0)).toBe("descend d'une octave");
    expect(stepWords(3, 3)).toBe('est la même que la précédente');
  });
});
