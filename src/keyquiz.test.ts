import { describe, expect, it } from 'vitest';
import { checkKeyAnswer, keysForFamily, pickKey } from './keyquiz';
import { keySignatureNotes } from './music';

describe('keySignatureNotes', () => {
  it("donne les notes altérées dans l'ordre de l'armure", () => {
    expect(keySignatureNotes(0)).toEqual([]);
    expect(keySignatureNotes(3)).toEqual(['F', 'C', 'G']);
    expect(keySignatureNotes(-2)).toEqual(['B', 'E']);
    expect(keySignatureNotes(7)).toEqual(['F', 'C', 'G', 'D', 'A', 'E', 'B']);
    expect(keySignatureNotes(-7)).toEqual(['B', 'E', 'A', 'D', 'G', 'C', 'F']);
  });
});

describe('checkKeyAnswer', () => {
  it('accepte les notes altérées dans le désordre si l’ordre n’est pas demandé', () => {
    expect(checkKeyAnswer(3, [], 'G', false)).toBe('correct');
    expect(checkKeyAnswer(3, ['G'], 'F', false)).toBe('correct');
  });

  it("exige l'ordre quand il est demandé", () => {
    expect(checkKeyAnswer(3, [], 'G', true)).toBe('wrong-order');
    expect(checkKeyAnswer(3, ['F'], 'C', true)).toBe('correct');
    expect(checkKeyAnswer(-3, ['B'], 'E', true)).toBe('correct');
  });

  it('refuse les notes non altérées et ignore celles déjà trouvées', () => {
    expect(checkKeyAnswer(2, [], 'E', true)).toBe('not-altered');
    expect(checkKeyAnswer(0, [], 'F', false)).toBe('not-altered');
    expect(checkKeyAnswer(2, ['F'], 'F', false)).toBe('already-found');
  });
});

describe('pickKey', () => {
  it('reste dans la famille et ne répète pas la même armure', () => {
    expect(keysForFamily('sharps')).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(keysForFamily('flats')).toEqual([-1, -2, -3, -4, -5, -6, -7]);
    expect(keysForFamily('both')).toHaveLength(15);
    for (let i = 0; i < 100; i++) {
      const rng = () => (i + 0.5) / 100;
      const key = pickKey('flats', -3, rng);
      expect(key).toBeLessThan(0);
      expect(key).not.toBe(-3);
    }
  });
});
