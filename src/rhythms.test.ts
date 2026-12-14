import { describe, expect, it } from 'vitest';
import {
  TIME_SIGNATURES, beatsIn, countLabels, durationText, evaluateTaps, figureFor, figuresFor, generateMeasure, onsets,
  type RhythmLevel,
} from './rhythms';

function seeded(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('figures', () => {
  it('nomme les figures et leurs durées', () => {
    expect(figureFor({ units: 4, rest: false }).name).toBe('noire');
    expect(figureFor({ units: 6, rest: false }).name).toBe('noire pointée');
    expect(figureFor({ units: 8, rest: true }).name).toBe('demi-pause');
    expect(figureFor({ units: 2, rest: true }).name).toBe('demi-soupir');
    expect(durationText(4)).toBe('1 temps');
    expect(durationText(2)).toBe('½ temps');
    expect(durationText(1)).toBe('¼ de temps');
    expect(durationText(3)).toBe('¾ de temps');
    expect(durationText(6)).toBe('1 temps ½');
    expect(durationText(12)).toBe('3 temps');
  });

  it('propose plus de figures à chaque niveau', () => {
    expect(figuresFor(1, false).map((f) => f.name)).toEqual(['ronde', 'blanche', 'noire']);
    expect(figuresFor(2, true).map((f) => f.name)).toEqual(['pause', 'demi-pause', 'soupir', 'demi-soupir']);
    expect(figuresFor(3, false)).toHaveLength(8);
  });
});

describe('generateMeasure', () => {
  const allowed: Record<RhythmLevel, number[]> = { 1: [16, 8, 4], 2: [16, 12, 8, 4, 2], 3: [16, 12, 8, 6, 4, 3, 2, 1] };

  it('remplit exactement la mesure, avec les figures du niveau', () => {
    for (const ts of TIME_SIGNATURES) {
      for (const level of [1, 2, 3] as RhythmLevel[]) {
        for (let seed = 1; seed <= 200; seed++) {
          const events = generateMeasure(ts, level, seeded(seed));
          expect(events.reduce((sum, e) => sum + e.units, 0)).toBe(beatsIn(ts) * 4);
          expect(events.filter((e) => !e.rest).length).toBeGreaterThanOrEqual(2);
          for (const e of events) {
            expect(allowed[level]).toContain(e.units);
            expect(() => figureFor(e)).not.toThrow(); // jamais de silence pointé
          }
        }
      }
    }
  });

  it('place les figures longues sur les temps forts', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const events = generateMeasure('4/4', 3, seeded(seed));
      onsets(events).forEach((at, i) => {
        if (events[i].units >= 4) expect(at % 4).toBe(0); // une noire ou plus commence sur un temps
        if (events[i].units === 8 || events[i].units === 6) expect(at % 8).toBe(0); // temps 1 ou 3
        if (events[i].units >= 12) expect(at).toBe(0);
      });
    }
  });

  it('ne met pas de ronde hors du 4/4', () => {
    for (let seed = 1; seed <= 200; seed++) {
      expect(generateMeasure('3/4', 2, seeded(seed)).some((e) => e.units === 16)).toBe(false);
    }
  });
});

describe('comptage', () => {
  it('donne les attaques et le comptage', () => {
    const events = [{ units: 4, rest: false }, { units: 2, rest: false }, { units: 2, rest: true }, { units: 1, rest: false }, { units: 3, rest: false }];
    expect(onsets(events)).toEqual([0, 4, 6, 8, 9]);
    expect(countLabels(events)).toEqual(['1', '2', 'et', '3', '']);
  });
});

describe('evaluateTaps', () => {
  it('classe les frappes justes, en avance, en retard et manquées', () => {
    const { results, extra } = evaluateTaps([0, 0.5, 1, 1.5], [0.02, 0.36, 1.13], 0.08);
    expect(results).toEqual(['ok', 'early', 'late', 'missed']);
    expect(extra).toBe(0);
  });

  it('compte les frappes en trop et n’utilise chaque frappe qu’une fois', () => {
    const { results, extra } = evaluateTaps([0, 0.1], [0.05, 0.7, 0.9], 0.08);
    expect(results).toEqual(['ok', 'missed']);
    expect(extra).toBe(2);
  });
});
