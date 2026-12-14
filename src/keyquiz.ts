// Exercice « quelles notes l'armure altère-t-elle ? » : logique pure, sans DOM.
import { KEY_SIGNATURES, keySignatureNotes, type KeySignature, type Letter } from './music';

export type KeyFamily = 'sharps' | 'flats' | 'both';

export type KeyAnswer =
  | 'correct' // note altérée, pas encore trouvée (et la bonne dans l'ordre, si l'ordre est demandé)
  | 'wrong-order' // note bien altérée, mais pas celle qui vient maintenant dans l'ordre
  | 'not-altered' // note que l'armure n'altère pas
  | 'already-found';

/** Juge une réponse ; `found` est la liste des notes déjà trouvées. */
export function checkKeyAnswer(key: KeySignature, found: Letter[], letter: Letter, inOrder: boolean): KeyAnswer {
  const altered = keySignatureNotes(key);
  if (found.includes(letter)) return 'already-found';
  if (!altered.includes(letter)) return 'not-altered';
  if (inOrder && altered[found.length] !== letter) return 'wrong-order';
  return 'correct';
}

/** Armures possibles pour une famille ; « sans altération » n'est proposée qu'avec « les deux ». */
export function keysForFamily(family: KeyFamily): KeySignature[] {
  if (family === 'sharps') return KEY_SIGNATURES.filter((k) => k > 0);
  if (family === 'flats') return KEY_SIGNATURES.filter((k) => k < 0);
  return KEY_SIGNATURES;
}

/** Tire une armure de la famille, différente de la précédente. */
export function pickKey(family: KeyFamily, previous: KeySignature | null, rng: () => number = Math.random): KeySignature {
  const keys = keysForFamily(family).filter((k) => k !== previous);
  return keys[Math.floor(rng() * keys.length)];
}
