import { describe, expect, it } from 'vitest';
import { CLEF_RANGE, noteName, staffIndex } from './music';
import {
  FAMILY_TYPES, buildChord, chordName, figuredBass, generateChord,
  type ChordType, type Root,
} from './chords';

const C4 = staffIndex('C', 4);
const pos = (letter: Root['letter'], octave = 4) => staffIndex(letter, octave);
const names = (root: Root, type: ChordType, inversion = 0, rootPos = pos(root.letter)) =>
  buildChord(root, type, inversion, rootPos)!.notes.map(noteName).join(' ');

function seeded(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('buildChord', () => {
  it('construit les accords de trois sons', () => {
    expect(names({ letter: 'C', alteration: 0 }, 'major')).toBe('Do Mi Sol');
    expect(names({ letter: 'D', alteration: 0 }, 'major')).toBe('Ré Fa♯ La');
    expect(names({ letter: 'D', alteration: 0 }, 'minor')).toBe('Ré Fa La');
    expect(names({ letter: 'B', alteration: 0 }, 'diminished')).toBe('Si Ré Fa');
    expect(names({ letter: 'C', alteration: 0 }, 'augmented')).toBe('Do Mi Sol♯');
    expect(names({ letter: 'E', alteration: -1 }, 'major')).toBe('Mi♭ Sol Si♭');
  });

  it('construit les accords de septième', () => {
    expect(names({ letter: 'G', alteration: 0 }, 'dominant7')).toBe('Sol Si Ré Fa');
    expect(names({ letter: 'C', alteration: 0 }, 'major7')).toBe('Do Mi Sol Si');
    expect(names({ letter: 'D', alteration: 0 }, 'minor7')).toBe('Ré Fa La Do');
    expect(names({ letter: 'B', alteration: 0 }, 'half-diminished7')).toBe('Si Ré Fa La');
    expect(names({ letter: 'C', alteration: 1 }, 'diminished7')).toBe('Do♯ Mi Sol Si♭');
  });

  it('place la bonne note à la basse selon le renversement', () => {
    expect(names({ letter: 'C', alteration: 0 }, 'major', 1)).toBe('Mi Sol Do');
    expect(names({ letter: 'C', alteration: 0 }, 'major', 2)).toBe('Sol Do Mi');
    expect(names({ letter: 'G', alteration: 0 }, 'dominant7', 3, pos('G', 3))).toBe('Fa Sol Si Ré');
    const chord = buildChord({ letter: 'C', alteration: 0 }, 'major', 1, C4)!;
    expect(chord.notes.map((n) => n.midi)).toEqual([64, 67, 72]);
    expect(chord.tones.map(noteName)).toEqual(['Do', 'Mi', 'Sol']);
  });

  it('refuse les accords qui demandent une double altération', () => {
    expect(buildChord({ letter: 'C', alteration: 0 }, 'diminished7', 0, C4)).toBeNull(); // Si𝄫
    expect(buildChord({ letter: 'G', alteration: 1 }, 'augmented', 0, pos('G'))).toBeNull(); // Ré𝄪
  });
});

describe('noms', () => {
  it('nomme les accords et les chiffrages', () => {
    expect(chordName({ root: { letter: 'F', alteration: 1 }, type: 'minor' })).toBe('Fa♯ mineur');
    expect(chordName({ root: { letter: 'G', alteration: 0 }, type: 'dominant7' })).toBe('Sol septième de dominante');
    expect(figuredBass(3, 1)).toBe('6');
    expect(figuredBass(3, 2)).toBe('6/4');
    expect(figuredBass(4, 3)).toBe('2');
  });
});

describe('generateChord', () => {
  it('respecte les types, la tessiture et les renversements', () => {
    for (const clef of ['treble', 'bass'] as const) {
      const { low, high } = CLEF_RANGE[clef];
      for (let seed = 1; seed <= 300; seed++) {
        const types = FAMILY_TYPES.all;
        const chord = generateChord(clef, types, true, null, seeded(seed));
        expect(chord.notes).toHaveLength(chord.tones.length);
        expect(chord.inversion).toBeLessThan(chord.tones.length);
        // La basse est la note de l'accord qui correspond au renversement.
        expect(chord.notes[0].pitchClass).toBe(chord.tones[chord.inversion].pitchClass);
        for (const n of chord.notes) {
          expect(staffIndex(n.letter, n.octave)).toBeGreaterThanOrEqual(low);
          expect(staffIndex(n.letter, n.octave)).toBeLessThanOrEqual(high);
          expect(['Mi♯', 'Si♯', 'Do♭', 'Fa♭']).not.toContain(noteName(n));
        }
        // Notes serrées : chaque note est plus aiguë que la précédente.
        chord.notes.slice(1).forEach((n, i) => expect(n.midi).toBeGreaterThan(chord.notes[i].midi));
      }
    }
  });

  it("reste en état fondamental quand les renversements ne sont pas demandés", () => {
    for (let seed = 1; seed <= 100; seed++) {
      const chord = generateChord('treble', FAMILY_TYPES.triads, false, null, seeded(seed));
      expect(chord.inversion).toBe(0);
      expect(FAMILY_TYPES.triads).toContain(chord.type);
    }
  });

  it('ne répète pas le même accord deux fois de suite', () => {
    const previous = { root: { letter: 'C', alteration: 0 } as Root, type: 'major' as ChordType };
    for (let seed = 1; seed <= 100; seed++) {
      const chord = generateChord('treble', ['major'], false, previous, seeded(seed));
      expect(chordName(chord)).not.toBe('Do majeur');
    }
  });
});
