import { describe, expect, it } from 'vitest';
import { KEY_SIGNATURES } from './music';
import {
  alterationFromKey, answerFor, generateRelativeQuestion, keyName, letterOffset, relativePath, signatureText,
  type Direction,
} from './relativekeys';
import { scaleNoteName } from './scales';

function seeded(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('tonalités relatives', () => {
  it('nomme les deux tonalités de chaque armure', () => {
    expect([keyName(0, 'major'), keyName(0, 'minor')]).toEqual(['Do majeur', 'La mineur']);
    expect([keyName(2, 'major'), keyName(2, 'minor')]).toEqual(['Ré majeur', 'Si mineur']);
    expect([keyName(-3, 'major'), keyName(-3, 'minor')]).toEqual(['Mi♭ majeur', 'Do mineur']);
    expect([keyName(7, 'major'), keyName(7, 'minor')]).toEqual(['Do♯ majeur', 'La♯ mineur']);
    expect([keyName(-7, 'major'), keyName(-7, 'minor')]).toEqual(['Do♭ majeur', 'La♭ mineur']);
  });

  it('donne la relative dans l’autre mode', () => {
    expect(scaleNoteName(answerFor({ key: 1, from: 'major' }))).toBe('Mi');
    expect(scaleNoteName(answerFor({ key: -1, from: 'minor' }))).toBe('Fa');
    expect(scaleNoteName(answerFor({ key: 3, from: 'major' }))).toBe('Fa♯');
  });

  it('place toujours les deux toniques à une tierce mineure', () => {
    for (const key of KEY_SIGNATURES) {
      const path = relativePath({ key, from: 'major' });
      expect(path).toHaveLength(3);
      expect(scaleNoteName(path[0])).toBe(keyName(key, 'major').split(' ')[0]);
      expect(scaleNoteName(path[2])).toBe(keyName(key, 'minor').split(' ')[0]);
      const upward = relativePath({ key, from: 'minor' });
      expect(upward.map(scaleNoteName)).toEqual([...path].reverse().map(scaleNoteName));
    }
  });

  it('dit si l’altération de la réponse vient de l’armure', () => {
    expect(alterationFromKey({ key: 3, from: 'major' })).toBe(true); // Fa♯ mineur : Fa♯ est à l'armure
    expect(alterationFromKey({ key: 0, from: 'major' })).toBe(false);
    expect(alterationFromKey({ key: -3, from: 'minor' })).toBe(true); // Mi♭ majeur
  });

  it('décrit l’armure', () => {
    expect(signatureText(0)).toBe('sans altération');
    expect(signatureText(2)).toBe('2 ♯ (Fa♯ Do♯)');
    expect(signatureText(-1)).toBe('1 ♭ (Si♭)');
  });

  it('respecte les options et ne répète pas la question', () => {
    for (const direction of ['to-minor', 'to-major', 'both'] as Direction[]) {
      let previous = null;
      for (let seed = 1; seed <= 200; seed++) {
        const q = generateRelativeQuestion(3, direction, previous, seeded(seed));
        expect(Math.abs(q.key)).toBeLessThanOrEqual(3);
        if (direction === 'to-minor') expect(q.from).toBe('major');
        if (direction === 'to-major') expect(q.from).toBe('minor');
        if (previous) expect(q).not.toEqual(previous);
        previous = q;
      }
    }
  });

  it('décale les lettres', () => {
    expect(letterOffset('C', -2)).toBe('A');
    expect(letterOffset('A', 2)).toBe('C');
  });
});
