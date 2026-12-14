import { describe, expect, it } from 'vitest';
import {
  candidates, changedLetters, generateModulation, generatePair, neighbors, parallel, relationBetween, tonalityName,
} from './neighbors';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const names = (list: { key: number; mode: 'major' | 'minor' }[]) => list.map(tonalityName).sort();

describe('neighbors', () => {
  it('donne les cinq voisines de Do majeur et de La mineur', () => {
    expect(names(neighbors({ key: 0, mode: 'major' }).map((n) => n.tonality)))
      .toEqual(['Fa majeur', 'La mineur', 'Mi mineur', 'Ré mineur', 'Sol majeur']);
    expect(names(neighbors({ key: 0, mode: 'minor' }).map((n) => n.tonality)))
      .toEqual(['Do majeur', 'Fa majeur', 'Mi mineur', 'Ré mineur', 'Sol majeur']);
  });

  it('nomme chaque relation', () => {
    const d = { key: 2, mode: 'major' as const }; // Ré majeur
    expect(relationBetween(d, { key: 2, mode: 'minor' })).toBe('relative'); // Si mineur
    expect(relationBetween(d, { key: 3, mode: 'major' })).toBe('dominant'); // La majeur
    expect(relationBetween(d, { key: 1, mode: 'major' })).toBe('subdominant'); // Sol majeur
    expect(relationBetween(d, { key: 3, mode: 'minor' })).toBe('dominant-relative'); // Fa♯ mineur
    expect(relationBetween(d, { key: 1, mode: 'minor' })).toBe('subdominant-relative'); // Mi mineur
    expect(relationBetween(d, { key: -1, mode: 'minor' })).toBe(null); // Ré mineur, homonyme
  });

  it('l’homonyme a trois altérations d’écart', () => {
    expect(tonalityName(parallel({ key: 2, mode: 'major' })!)).toBe('Ré mineur');
    expect(tonalityName(parallel({ key: -3, mode: 'minor' })!)).toBe('Do majeur');
  });
});

describe('candidates', () => {
  it('contient les cinq voisines, l’homonyme, mais pas la tonalité elle-même', () => {
    for (let key = -5; key <= 5; key++) {
      for (const mode of ['major', 'minor'] as const) {
        const t = { key, mode };
        const list = candidates(t, seeded(key + 10));
        expect(list.some((c) => c.key === key && c.mode === mode)).toBe(false);
        for (const n of neighbors(t)) expect(list).toContainEqual(n.tonality);
        const p = parallel(t);
        if (p) expect(list).toContainEqual(p);
        expect(new Set(list.map(tonalityName)).size).toBe(list.length);
      }
    }
  });
});

describe('generatePair', () => {
  it('propose surtout des voisines, parfois des pièges', () => {
    const rng = seeded(3);
    let related = 0;
    for (let i = 0; i < 300; i++) {
      const { from, to } = generatePair(4, ['major', 'minor'], null, rng);
      expect(Math.abs(from.key)).toBeLessThanOrEqual(4);
      if (relationBetween(from, to)) related++;
    }
    expect(related).toBeGreaterThan(200);
    expect(related).toBeLessThan(300);
  });
});

describe('changedLetters', () => {
  it('donne les notes qui changent d’une gamme à l’autre', () => {
    expect(changedLetters({ key: 0, mode: 'major' }, { key: 1, mode: 'major' })).toEqual(['F']);
    expect(changedLetters({ key: 0, mode: 'major' }, { key: 0, mode: 'minor' })).toEqual(['G']);
    expect(changedLetters({ key: 0, mode: 'major' }, { key: 1, mode: 'minor' })).toEqual(['D', 'F']);
  });
});

describe('generateModulation', () => {
  it('module vers une voisine, finit sur sa tonique et montre les notes qui changent', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const clef = seed % 2 ? 'treble' : 'bass';
      const m = generateModulation(clef, 4, ['major', 'minor'], null, seeded(seed));
      expect(relationBetween(m.from, m.to)).toBe(m.relation);
      expect(m.measures).toHaveLength(3);
      const notes = m.measures.flat();
      expect(notes).toHaveLength(12);
      const last = notes[notes.length - 1];
      expect(tonalityName({ key: m.to.key, mode: m.to.mode }).startsWith(
        ['Do', 'Ré', 'Mi', 'Fa', 'Sol', 'La', 'Si']['CDEFGAB'.indexOf(last.letter)])).toBe(true);
      const ending = new Set(m.measures.slice(1).flat().map((n) => n.letter));
      for (const letter of changedLetters(m.from, m.to)) expect(ending.has(letter)).toBe(true);
      // La portée garde l'armure de départ : les notes nouvelles portent un signe.
      expect(notes.every((n) => Math.abs(n.alteration) <= 1)).toBe(true);
    }
  });
});
