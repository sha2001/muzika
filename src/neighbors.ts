// Tonalités voisines : les cinq tonalités dont l'armure diffère d'au plus une altération (logique pure).
import { generateDictation, type Mode, type Motion } from './melody';
import { LETTERS, keyAlteration, staffIndex, type Clef, type KeySignature, type Letter, type ResolvedNote } from './music';
import { keyName, other, tonicOf } from './relativekeys';
import { writeInKey } from './transpose';

export interface Tonality {
  key: KeySignature;
  mode: Mode;
}

export type Relation = 'relative' | 'dominant' | 'subdominant' | 'dominant-relative' | 'subdominant-relative';

export const RELATIONS: Relation[] = ['relative', 'dominant', 'subdominant', 'dominant-relative', 'subdominant-relative'];

export const RELATION_NAMES: Record<Relation, string> = {
  relative: 'relative',
  dominant: 'tonalité de la dominante',
  subdominant: 'tonalité de la sous-dominante',
  'dominant-relative': 'relative de la dominante',
  'subdominant-relative': 'relative de la sous-dominante',
};

/** Armure et mode de chaque voisine : ±1 altération (dominante, sous-dominante), et les relatives. */
const RELATION_SHAPES: Record<Relation, { shift: number; sameMode: boolean }> = {
  relative: { shift: 0, sameMode: false },
  dominant: { shift: 1, sameMode: true },
  subdominant: { shift: -1, sameMode: true },
  'dominant-relative': { shift: 1, sameMode: false },
  'subdominant-relative': { shift: -1, sameMode: false },
};

export const tonalityName = (t: Tonality) => keyName(t.key, t.mode);
export const sameTonality = (a: Tonality, b: Tonality) => a.key === b.key && a.mode === b.mode;

/** La voisine d'une relation donnée, ou null hors des armures (au-delà de 7 altérations). */
export function neighbor(t: Tonality, relation: Relation): Tonality | null {
  const { shift, sameMode } = RELATION_SHAPES[relation];
  const key = t.key + shift;
  return Math.abs(key) > 7 ? null : { key, mode: sameMode ? t.mode : other(t.mode) };
}

export function neighbors(t: Tonality): { tonality: Tonality; relation: Relation }[] {
  return RELATIONS.flatMap((relation) => {
    const tonality = neighbor(t, relation);
    return tonality ? [{ tonality, relation }] : [];
  });
}

/** La relation de b par rapport à a, ou null si b n'est pas voisine de a. */
export function relationBetween(a: Tonality, b: Tonality): Relation | null {
  return RELATIONS.find((relation) => {
    const n = neighbor(a, relation);
    return n !== null && sameTonality(n, b);
  }) ?? null;
}

/** Tonalité homonyme : même tonique, autre mode (3 altérations d'écart, donc jamais voisine). */
export function parallel(t: Tonality): Tonality | null {
  const key = t.key + (t.mode === 'major' ? -3 : 3);
  return Math.abs(key) > 7 ? null : { key, mode: other(t.mode) };
}

type Rng = () => number;

function shuffle<T>(items: T[], rng: Rng): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

const MODES: Mode[] = ['major', 'minor'];

/** Une tonalité de départ au hasard, différente de la précédente. */
export function randomTonality(maxKey: number, modes: Mode[], previous: Tonality | null, rng: Rng = Math.random): Tonality {
  const all = modes.flatMap((mode) =>
    Array.from({ length: 2 * maxKey + 1 }, (_, i) => ({ key: i - maxKey, mode })));
  const choices = all.filter((t) => !previous || !sameTonality(t, previous));
  return choices[Math.floor(rng() * choices.length)];
}

/**
 * Les tonalités proposées pour « trouver les voisines » : les armures de k−2 à k+2 dans les deux modes
 * (sauf la tonalité elle-même) et l'homonyme, piège classique. Dans un ordre mélangé.
 */
export function candidates(t: Tonality, rng: Rng = Math.random): Tonality[] {
  const list: Tonality[] = [];
  for (let shift = -2; shift <= 2; shift++) {
    for (const mode of MODES) {
      const key = t.key + shift;
      if (Math.abs(key) <= 7 && !(shift === 0 && mode === t.mode)) list.push({ key, mode });
    }
  }
  const p = parallel(t);
  if (p && !list.some((c) => sameTonality(c, p))) list.push(p);
  return shuffle(list, rng);
}

/** Une paire de tonalités pour « quelle relation ? » : voisine le plus souvent, parfois non (homonyme, 2 altérations). */
export function generatePair(
  maxKey: number,
  modes: Mode[],
  previous: { from: Tonality; to: Tonality } | null,
  rng: Rng = Math.random,
): { from: Tonality; to: Tonality } {
  for (;;) {
    const from = randomTonality(maxKey, modes, previous?.from ?? null, rng);
    let to: Tonality | null;
    if (rng() < 0.8) {
      to = neighbor(from, RELATIONS[Math.floor(rng() * RELATIONS.length)]);
    } else {
      const traps = [parallel(from), { key: from.key + (rng() < 0.5 ? 2 : -2), mode: from.mode }];
      to = traps[Math.floor(rng() * traps.length)];
    }
    if (to && Math.abs(to.key) <= 7) return { from, to };
  }
}

/** Altération de chaque lettre dans la gamme (mineur harmonique : sensible haussée). */
function scaleAlteration(t: Tonality, letter: Letter): number {
  const tonic = tonicOf(t.key, t.mode);
  const leading = LETTERS[(LETTERS.indexOf(tonic.letter) + 6) % 7];
  return keyAlteration(t.key, letter) + (t.mode === 'minor' && letter === leading ? 1 : 0);
}

/** Les notes qui changent d'une gamme à l'autre (ex. Do majeur → Sol majeur : Fa). */
export function changedLetters(from: Tonality, to: Tonality): Letter[] {
  return LETTERS.filter((letter) => scaleAlteration(from, letter) !== scaleAlteration(to, letter));
}

export interface Modulation {
  from: Tonality;
  to: Tonality;
  relation: Relation;
  /** 3 mesures : la 1re dans la tonalité de départ, les 2 suivantes dans la voisine ; écrites avec l'armure de départ. */
  measures: ResolvedNote[][];
}

/**
 * Une mélodie qui module : une mesure dans la tonalité de départ, puis deux dans une voisine, en finissant
 * sur sa tonique. La partie modulante contient toutes les notes qui changent, pour qu'on puisse la reconnaître.
 */
export function generateModulation(
  clef: Clef,
  maxKey: number,
  modes: Mode[],
  previous: Modulation | null,
  rng: Rng = Math.random,
  motion: Motion = 'thirds',
): Modulation {
  for (let attempt = 0; attempt < 5000; attempt++) {
    const from = randomTonality(maxKey, modes, previous?.from ?? null, rng);
    const options = neighbors(from);
    const { tonality: to, relation } = options[Math.floor(rng() * options.length)];
    // Sensible déjà diésée par l'armure (Sol♯ mineur et au-delà) : il faudrait un double dièse.
    if (to.mode === 'minor' && to.key >= 5) continue;
    const start = generateDictation({ clef, keys: [from], motion, measures: 2 }, rng).measures[0];
    const end = generateDictation({ clef, keys: [to], motion, measures: 2 }, rng).measures;
    const notes = [start, ...end];
    // Une jonction chantable : au plus une quarte entre les deux parties.
    const jump = staffIndex(end[0][0].letter, end[0][0].octave) - staffIndex(start[3].letter, start[3].octave);
    if (Math.abs(jump) > 3) continue;
    const present = new Set(end.flat().map((n) => n.letter));
    if (!changedLetters(from, to).every((letter) => present.has(letter))) continue;
    return { from, to, relation, measures: writeInKey(notes, from.key) };
  }
  throw new Error('Impossible de générer une modulation');
}
