// Tonalités relatives : même armure, une majeure et une mineure (logique pure).
import { LETTERS, keyAlteration, keySignatureNotes, type Alteration, type KeySignature, type Letter } from './music';
import { buildScale, scaleNoteName, tonicFor, type Tonic } from './scales';

export type Mode = 'major' | 'minor';
/** Sens de la question : de la majeure vers sa relative mineure, l'inverse, ou les deux. */
export type Direction = 'to-minor' | 'to-major' | 'both';

export interface RelativeQuestion {
  key: KeySignature;
  from: Mode; // mode de la tonalité donnée ; la réponse est dans l'autre mode
}

export const other = (mode: Mode): Mode => (mode === 'major' ? 'minor' : 'major');

export function tonicOf(key: KeySignature, mode: Mode): Tonic {
  return tonicFor(key, mode === 'major' ? 'major' : 'natural-minor');
}

export function keyName(key: KeySignature, mode: Mode): string {
  return `${scaleNoteName(tonicOf(key, mode))} ${mode === 'major' ? 'majeur' : 'mineur'}`;
}

/** « 2 ♯ (Fa♯ Do♯) », « sans altération ». */
export function signatureText(key: KeySignature): string {
  if (key === 0) return 'sans altération';
  const sign = key > 0 ? '♯' : '♭';
  const notes = keySignatureNotes(key).map((letter) => scaleNoteName({ letter, alteration: key > 0 ? 1 : -1 }));
  return `${Math.abs(key)} ${sign} (${notes.join(' ')})`;
}

/**
 * Le chemin d'une tonique à l'autre, en nommant chaque note : la relative mineure est trois notes plus bas
 * (6e degré de la majeure), la relative majeure trois notes plus haut (3e degré de la mineure).
 * Les deux toniques sont à une tierce mineure (1 ton ½).
 */
export function relativePath(question: RelativeQuestion): Tonic[] {
  const major = buildScale(tonicOf(question.key, 'major'), 'major', 4);
  // 6e, 7e degrés et octave de la majeure : la relative mineure, puis la remontée vers la tonique.
  const path = [major[5], major[6], major[7]].map((n) => ({ letter: n.letter, alteration: n.alteration as Alteration }));
  return question.from === 'major' ? path.reverse() : path;
}

/** Bonne réponse en deux temps : la lettre, puis l'altération. */
export function answerFor(question: RelativeQuestion): Tonic {
  return tonicOf(question.key, other(question.from));
}

/** L'altération de la réponse vient-elle de l'armure ? (sinon, la note est naturelle) */
export function alterationFromKey(question: RelativeQuestion): boolean {
  const answer = answerFor(question);
  return answer.alteration !== 0 && keyAlteration(question.key, answer.letter) === answer.alteration;
}

type Rng = () => number;

/** Une question au hasard, différente de la précédente. */
export function generateRelativeQuestion(
  maxAccidentals: number,
  direction: Direction,
  previous: RelativeQuestion | null,
  rng: Rng = Math.random,
): RelativeQuestion {
  const modes: Mode[] = direction === 'to-minor' ? ['major'] : direction === 'to-major' ? ['minor'] : ['major', 'minor'];
  const candidates: RelativeQuestion[] = [];
  for (let key = -maxAccidentals; key <= maxAccidentals; key++) {
    for (const from of modes) {
      if (previous && previous.key === key && previous.from === from) continue;
      candidates.push({ key, from });
    }
  }
  return candidates[Math.floor(rng() * candidates.length)];
}

/** Lettre suivante ou précédente (pour les indices). */
export function letterOffset(letter: Letter, steps: number): Letter {
  return LETTERS[(LETTERS.indexOf(letter) + steps + 70) % 7];
}
