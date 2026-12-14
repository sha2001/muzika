import { describe, expect, it } from 'vitest';
import {
  MODES, MODE_SETS, buildMode, characteristicNotes, generateModeQuestion, modeLabel, modeSteps, parentKey, parentTonic,
  type ModeName, type TonicSet,
} from './modal';
import { scaleNoteName } from './scales';

function seeded(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const names = (notes: { letter: Parameters<typeof scaleNoteName>[0]['letter']; alteration: number }[]) =>
  notes.map((n) => scaleNoteName(n)).join(' ');

describe('modes', () => {
  it('donne la structure en tons et demi-tons de chaque mode', () => {
    expect(modeSteps('ionian')).toEqual([2, 2, 1, 2, 2, 2, 1]);
    expect(modeSteps('dorian')).toEqual([2, 1, 2, 2, 2, 1, 2]);
    expect(modeSteps('locrian')).toEqual([1, 2, 2, 1, 2, 2, 2]);
  });

  it('construit les modes « blancs » de la gamme de Do majeur', () => {
    MODES.forEach((mode, i) => {
      const tonic = { letter: (['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const)[i], alteration: 0 as const };
      expect(parentKey(tonic, mode)).toBe(0);
      expect(buildMode(tonic, mode, 4).every((n) => n.alteration === 0)).toBe(true);
    });
  });

  it('écrit les modes sur Do avec les altérations de leur gamme mère', () => {
    const c = { letter: 'C', alteration: 0 } as const;
    expect(names(buildMode(c, 'dorian', 4))).toBe('Do Ré Mi♭ Fa Sol La Si♭ Do');
    expect(names(buildMode(c, 'lydian', 4))).toBe('Do Ré Mi Fa♯ Sol La Si Do');
    expect(names(buildMode(c, 'locrian', 4))).toBe('Do Ré♭ Mi♭ Fa Sol♭ La♭ Si♭ Do');
    expect(scaleNoteName(parentTonic(c, 'mixolydian')!)).toBe('Fa');
    expect(scaleNoteName(parentTonic(c, 'phrygian')!)).toBe('La♭');
  });

  it('respecte les écarts du mode, quelle que soit la tonique', () => {
    for (const mode of MODES) {
      for (const tonics of ['c', 'white', 'all'] as TonicSet[]) {
        for (let seed = 1; seed <= 40; seed++) {
          const q = generateModeQuestion([mode], tonics, null, seeded(seed));
          const notes = buildMode(q.tonic, mode, 4);
          const steps = notes.slice(1).map((n, i) => n.midi - notes[i].midi);
          expect(steps).toEqual(modeSteps(mode));
          expect(notes.every((n) => Math.abs(n.alteration) <= 1)).toBe(true);
        }
      }
    }
  });

  it('nomme la note caractéristique par rapport au majeur ou au mineur', () => {
    const d = { letter: 'D', alteration: 0 } as const;
    expect(names(characteristicNotes(d, 'dorian'))).toBe('Si'); // Ré mineur a Si♭
    expect(names(characteristicNotes({ letter: 'F', alteration: 0 }, 'lydian'))).toBe('Si');
    expect(names(characteristicNotes({ letter: 'G', alteration: 0 }, 'mixolydian'))).toBe('Fa');
    expect(names(characteristicNotes({ letter: 'E', alteration: 0 }, 'phrygian'))).toBe('Fa');
    expect(characteristicNotes({ letter: 'A', alteration: 0 }, 'aeolian')).toEqual([]);
    expect(modeLabel({ letter: 'B', alteration: -1 }, 'mixolydian')).toBe('Si♭ mixolydien');
  });

  it('tire des questions dans la liste choisie, sans répéter la précédente', () => {
    let previous = null;
    for (let seed = 1; seed <= 200; seed++) {
      const q = generateModeQuestion(MODE_SETS.common, 'all', previous, seeded(seed));
      expect(MODE_SETS.common).toContain(q.mode as ModeName);
      expect(Math.abs(q.parent)).toBeLessThanOrEqual(4);
      if (previous) expect(q).not.toEqual(previous);
      previous = q;
    }
  });
});
