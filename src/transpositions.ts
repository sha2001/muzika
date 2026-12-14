import './style.css';
import { playMidi } from './audio';
import { tonesText } from './intervals';
import { ROMAN, scaleDegree, type Mode } from './melody';
import {
  LETTERS, SOLFEGE, alterationWord, keyAlteration, noteName,
  type Alteration, type Clef, type Letter, type ResolvedNote,
} from './music';
import { signatureText } from './relativekeys';
import { scaleNoteName } from './scales';
import { loadStaffFonts, renderStaff, type NoteState } from './staff';
import {
  countedLetters, generateTransposition, intervalText, tonalityName, tonicOf,
  type Direction, type IntervalSet, type Transposition, type TranspositionOptions,
} from './transpose';

const SERIES_LENGTH = 5;
const BEAT = 0.6; // secondes par noire

const KEY_SETS: Record<string, TranspositionOptions['keys']> = {
  c: [{ key: 0, mode: 'major' }],
  major2: [-2, -1, 0, 1, 2].map((key) => ({ key, mode: 'major' })),
  all2: [-2, -1, 0, 1, 2].flatMap((key) => [{ key, mode: 'major' as Mode }, { key, mode: 'minor' as Mode }]),
};
const DIRECTIONS: Record<string, Direction[]> = { up: [1], down: [-1], both: [1, -1] };

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const questionEl = $<HTMLParagraphElement>('question');
const sourceTitleEl = $<HTMLParagraphElement>('source-title');
const sourceEl = $<HTMLDivElement>('source');
const targetTitleEl = $<HTMLParagraphElement>('target-title');
const targetEl = $<HTMLDivElement>('target');
const messageEl = $<HTMLParagraphElement>('message');
const progressEl = $<HTMLParagraphElement>('progress');
const stepLettersEl = $<HTMLParagraphElement>('step-letters');
const lettersEl = $<HTMLDivElement>('letters');
const stepAlterationsEl = $<HTMLParagraphElement>('step-alterations');
const alterationsEl = $<HTMLDivElement>('alterations');
const explanationEl = $<HTMLElement>('explanation');
const nextEl = $<HTMLButtonElement>('next');
const playSourceEl = $<HTMLButtonElement>('play-source');
const playTargetEl = $<HTMLButtonElement>('play-target');
const clefEl = $<HTMLSelectElement>('clef');
const keysEl = $<HTMLSelectElement>('keys');
const intervalsEl = $<HTMLSelectElement>('intervals');
const directionEl = $<HTMLSelectElement>('direction');
const maxKeyEl = $<HTMLSelectElement>('max-key');
const newSeriesEl = $<HTMLButtonElement>('new-series');

/** Étapes : la nouvelle tonique (nom puis altération), puis chaque note (nom puis altération). */
type Step = 'key-letter' | 'key-alteration' | 'note-letter' | 'note-alteration' | 'done';

let question: Transposition | null = null;
let source: ResolvedNote[] = [];
let target: ResolvedNote[] = [];
let step: Step = 'key-letter';
let current = 0; // note à transposer
let errors = 0; // erreurs sur l'étape en cours (pour les indices)
let noteErrors: number[] = [];
let questionErrors = 0;
let position = 0;
let perfect = 0;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function makeButton(parent: HTMLElement, label: string, onClick: () => void): HTMLButtonElement {
  const button = el('button', 'letter', label);
  button.type = 'button';
  button.addEventListener('click', onClick);
  parent.append(button);
  return button;
}

function flash(button: HTMLButtonElement, kind: 'good' | 'bad'): void {
  button.classList.remove('good', 'bad');
  void button.offsetWidth; // relance l'animation
  button.classList.add(kind);
}

function say(text: string, kind: 'good' | 'bad' | 'info' = 'info'): void {
  messageEl.textContent = text;
  messageEl.dataset.kind = kind;
}

const letterButtons = new Map<Letter, HTMLButtonElement>(
  LETTERS.map((letter) => [letter, makeButton(lettersEl, SOLFEGE[letter], () => onLetter(letter))]),
);
const alterationButtons = new Map<Alteration, HTMLButtonElement>(
  ([-1, 0, 1] as Alteration[]).map((alteration) => [
    alteration,
    makeButton(alterationsEl, ['♭ Bémol', 'Sans altération', '♯ Dièse'][alteration + 1], () => onAlteration(alteration)),
  ]),
);

const sourceName = () => tonalityName(question!.key, question!.mode);
const targetName = () => tonalityName(question!.targetKey, question!.mode);
const ordinal = (n: number) => (n === 1 ? '1re' : `${n}e`);
const degreeText = (d: number) => (d === 0 ? 'Ier' : `${ROMAN[d]}e`);
const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);
const solfege = (letters: Letter[]) => letters.map((l) => SOLFEGE[l]).join(', ');
const moving = () => (question!.direction === 1 ? 'en montant' : 'en descendant');

/** La réponse attendue à l'étape en cours. */
function expected(): { letter: Letter; alteration: number } {
  if (step === 'key-letter' || step === 'key-alteration') return tonicOf(question!.targetKey, question!.mode);
  return target[current];
}

// ——— Séries ———

function newSeries(): void {
  position = 0;
  perfect = 0;
  question = null;
  newSeriesEl.classList.remove('pulse');
  newQuestion();
}

function newQuestion(): void {
  question = generateTransposition({
    clef: clefEl.value as Clef,
    keys: KEY_SETS[keysEl.value],
    intervals: intervalsEl.value as IntervalSet,
    directions: DIRECTIONS[directionEl.value],
    maxTargetKey: Number(maxKeyEl.value),
  }, question);
  source = question.measures.flat();
  target = question.target.flat();
  step = 'key-letter';
  current = 0;
  errors = 0;
  questionErrors = 0;
  noteErrors = target.map(() => 0);
  questionEl.textContent = `Transpose cette mélodie ${intervalText(question.interval, question.direction)}.`;
  say(`Trouve d'abord la nouvelle tonalité : ${sourceName()} transposé ${intervalText(question.interval, question.direction)}.`);
  render();
}

function render(): void {
  if (!question) return;
  const clef = clefEl.value as Clef;
  const done = step === 'done';
  const onNotes = step === 'note-letter' || step === 'note-alteration';

  sourceTitleEl.textContent = `Original — ${sourceName()}`;
  renderStaff(sourceEl, clef, question.key, question.measures,
    source.map((_, i) => (onNotes && i === current ? 'current' : 'pending')));

  const keyFound = step !== 'key-letter' && step !== 'key-alteration';
  targetTitleEl.textContent = keyFound
    ? `Transposition — ${targetName()} (armure ${signatureText(question.targetKey)})`
    : 'Transposition — tonalité à trouver';
  targetEl.hidden = !keyFound;
  if (keyFound) {
    const states: NoteState[] = target.map((_, i) =>
      i < current || done ? (noteErrors[i] ? 'corrected' : 'correct') : i === current ? 'current' : 'pending');
    renderStaff(targetEl, clef, question.targetKey, question.target, states, target.map((_, i) => !done && i >= current));
  }

  stepLettersEl.textContent = step === 'key-letter' || step === 'key-alteration'
    ? 'Nouvelle tonique'
    : done ? 'Note' : `Note ${current + 1} / ${target.length} : ${noteName(source[current])} devient…`;
  const answer = done ? null : expected();
  for (const [letter, button] of letterButtons) {
    button.disabled = step !== 'key-letter' && step !== 'note-letter';
    button.classList.toggle('found', !!answer && (step === 'key-alteration' || step === 'note-alteration') && letter === answer.letter);
  }
  stepAlterationsEl.hidden = alterationsEl.hidden = step !== 'key-alteration' && step !== 'note-alteration';
  for (const button of alterationButtons.values()) button.disabled = false;
  stepLettersEl.hidden = lettersEl.hidden = done;

  playTargetEl.disabled = !done;
  explanationEl.hidden = !done;
  if (done) renderExplanation();
  nextEl.hidden = !done || position >= SERIES_LENGTH - 1;
  const counted = keyFound ? ` · note ${Math.min(current + 1, target.length)} / ${target.length}` : '';
  progressEl.textContent = `Transposition ${position + 1} / ${SERIES_LENGTH}${counted} · erreurs : ${questionErrors} · sans erreur : ${perfect}`;
}

function clearButtons(): void {
  for (const button of [...letterButtons.values(), ...alterationButtons.values()]) button.classList.remove('found', 'good', 'bad');
}

function mistake(button: HTMLButtonElement, text: string): void {
  errors++;
  questionErrors++;
  if (step === 'note-letter' || step === 'note-alteration') noteErrors[current]++;
  flash(button, 'bad');
  say(text, 'bad');
  render();
}

// ——— Réponses ———

function onLetter(letter: Letter): void {
  if (!question || (step !== 'key-letter' && step !== 'note-letter')) return;
  const button = letterButtons.get(letter)!;
  const answer = expected();
  const { interval, direction } = question;
  if (letter !== answer.letter) {
    if (step === 'key-letter') {
      const tonic = tonicOf(question.key, question.mode);
      const path = countedLetters(tonic.letter, interval.number, direction);
      mistake(button, errors >= 1
        ? `Non. Indice : ${solfege(path)} — la nouvelle tonique est la ${ordinal(interval.number)} note.`
        : `Non. Compte ${interval.number} notes ${moving()} depuis ${scaleNoteName(tonic)}, ${scaleNoteName(tonic)} comprise.`);
    } else {
      const note = source[current];
      const path = countedLetters(note.letter, interval.number, direction);
      const degree = degreeOf(current);
      mistake(button, errors >= 1
        ? `Non. Indice : ${solfege(path)}. Ou en degrés : le ${degreeText(degree)} degré de ${sourceName()} devient le ${degreeText(degree)} degré de ${targetName()}.`
        : `Non. Compte ${interval.number} notes ${moving()} depuis ${noteName(note)}, ${noteName(note)} comprise.`);
    }
    return;
  }
  flash(button, 'good');
  errors = 0;
  step = step === 'key-letter' ? 'key-alteration' : 'note-alteration';
  say(`Oui, ${SOLFEGE[letter]}. Avec quelle altération ?`, 'good');
  render();
}

function onAlteration(alteration: Alteration): void {
  if (!question || (step !== 'key-alteration' && step !== 'note-alteration')) return;
  const button = alterationButtons.get(alteration)!;
  const answer = expected();
  if (alteration !== answer.alteration) {
    mistake(button, step === 'key-alteration' ? keyAlterationHint() : noteAlterationHint());
    return;
  }
  flash(button, 'good');
  errors = 0;
  clearButtons();
  if (step === 'key-alteration') {
    const tonic = tonicOf(question.targetKey, question.mode);
    step = 'note-letter';
    say(`Oui : ${targetName()}, armure ${signatureText(question.targetKey)}. Transpose maintenant chaque note.`, 'good');
    const midi = target.find((n) => n.letter === tonic.letter)?.midi;
    if (midi !== undefined) playMidi(midi, 0.8);
    render();
    return;
  }
  playMidi(target[current].midi, 0.8);
  const found = noteName(target[current]);
  current++;
  if (current < target.length) {
    step = 'note-letter';
    say(`Oui : ${noteName(source[current - 1])} → ${found}.`, 'good');
    render();
    return;
  }
  step = 'done';
  if (questionErrors === 0) perfect++;
  const last = position >= SERIES_LENGTH - 1;
  say(`Bravo, la mélodie est transposée en ${targetName()}.`
    + (last ? ` Série terminée : ${perfect} / ${SERIES_LENGTH} sans erreur.` : ''), 'good');
  if (last) newSeriesEl.classList.add('pulse');
  render();
  setTimeout(() => playMelody(target), 900);
  setTimeout(() => (last ? newSeriesEl : nextEl).focus());
}

/** Degré (0 à 6) de la note i de la mélodie originale. */
function degreeOf(i: number): number {
  const tonic = tonicOf(question!.key, question!.mode);
  return scaleDegree(LETTERS.indexOf(source[i].letter) - LETTERS.indexOf(tonic.letter));
}

function keyAlterationHint(): string {
  const { interval, key, mode, targetKey } = question!;
  const from = tonicOf(key, mode);
  const to = tonicOf(targetKey, mode);
  const name = `${intervalText(interval, question!.direction).replace(/ plus (haut|bas)$/, '')}`;
  if (errors === 0) return `Non. ${capitalize(name)} fait ${tonesText(interval.semitones)} : compte les tons entre ${scaleNoteName(from)} et ${SOLFEGE[to.letter]}.`;
  // Écart sans altération sur la nouvelle tonique, pour voir dans quel sens corriger.
  const natural = Math.abs(semitoneGap(from, { letter: to.letter, alteration: 0 }));
  return `Non. Indice : de ${scaleNoteName(from)} à ${SOLFEGE[to.letter]}, il y a ${tonesText(natural)} ; il en faut ${tonesText(interval.semitones)}.`;
}

/** Écart en demi-tons d'une tonique à l'autre, dans le sens de la transposition. */
function semitoneGap(from: { letter: Letter; alteration: number }, to: { letter: Letter; alteration: number }): number {
  const pc = (n: { letter: Letter; alteration: number }) => [0, 2, 4, 5, 7, 9, 11][LETTERS.indexOf(n.letter)] + n.alteration;
  const diff = question!.direction * (pc(to) - pc(from));
  return ((diff % 12) + 12) % 12;
}

function noteAlterationHint(): string {
  const { key, targetKey } = question!;
  const note = source[current];
  const answer = target[current];
  const sign = keyAlteration(targetKey, answer.letter);
  const shift = note.alteration - keyAlteration(key, note.letter); // +1 : note haussée par un signe, -1 : abaissée
  if (shift !== 0) {
    const way = shift > 0 ? 'haussée' : 'abaissée';
    if (errors === 0) return `Non. Dans l'original, la note ${noteName(note)} est ${way} d'un demi-ton par un signe : la note transposée doit l'être aussi.`;
    return `Non. Indice : dans l'armure de ${targetName()}, ${SOLFEGE[answer.letter]} serait ${scaleNoteName({ letter: answer.letter, alteration: sign })} ; ${way} d'un demi-ton, cela donne ${noteName(answer)}.`;
  }
  if (errors === 0) return `Non. Regarde l'armure de ${targetName()} : ${signatureText(targetKey)}.`;
  return sign === 0
    ? `Non. Indice : l'armure de ${targetName()} ne change pas les ${SOLFEGE[answer.letter]}.`
    : `Non. Indice : l'armure de ${targetName()} donne ${scaleNoteName({ letter: answer.letter, alteration: sign })}.`;
}

// ——— Explication ———

function renderExplanation(): void {
  if (!question) return;
  const { interval, direction, key, targetKey, mode } = question;
  const from = tonicOf(key, mode);
  const to = tonicOf(targetKey, mode);
  const path = countedLetters(from.letter, interval.number, direction);

  const table = el('table', 'memo-table');
  const head = el('tr');
  head.append(el('th', '', 'Original'), el('th', '', 'Degré'), el('th', '', 'Transposition'));
  const body = el('tbody');
  source.forEach((note, i) => {
    const row = el('tr');
    const marked = (n: ResolvedNote) => noteName(n) + (n.source === 'written' ? ` (${alterationWord(writtenValue(n))} écrit)` : '');
    row.append(el('td', '', marked(note)), el('td', '', ROMAN[degreeOf(i)]), el('td', '', marked(target[i])));
    body.append(row);
  });
  const thead = el('thead');
  thead.append(head);
  table.append(thead, body);

  const written = source
    .map((note, i) => ({ note, moved: target[i] }))
    .filter(({ note }) => note.source === 'written');
  const signs = written.length
    ? el('p', '', `Les signes de l'original se transposent aussi : ${[...new Map(written.map(({ note, moved }) =>
      [noteName(note), `${noteName(note)} → ${noteName(moved)}${moved.source === 'written' ? `, écrit avec un ${alterationWord(writtenValue(moved))}` : ''}`])).values()].join(' ; ')}`
      + (mode === 'minor' ? '. C\'est la sensible, haussée d\'un demi-ton dans les deux tonalités.' : '.'))
    : null;

  const parts: (HTMLElement | null)[] = [
    el('h3', '', `${sourceName()} → ${targetName()}`),
    el('p', '', `La tonique ${direction === 1 ? 'monte' : 'descend'} d'${intervalText(interval, direction).replace(/ plus (haut|bas)$/, '')} : on compte ${interval.number} notes (${solfege(path)}), soit ${tonesText(interval.semitones)} de ${scaleNoteName(from)} à ${scaleNoteName(to)}. L'armure passe de ${signatureText(key)} à ${signatureText(targetKey)}.`),
    el('p', '', `Chaque note garde son degré : par exemple, ${noteName(source[0])} (${degreeText(degreeOf(0))} degré de ${sourceName()}) devient ${noteName(target[0])} (${degreeText(degreeOf(0))} degré de ${targetName()}). La nouvelle armure donne les altérations des autres notes.`),
    table,
    signs,
  ];
  explanationEl.replaceChildren(...parts.filter((node): node is HTMLElement => node !== null));
}

/** Valeur du signe écrit devant une note (♯, ♭ ou ♮). */
function writtenValue(note: ResolvedNote): Alteration {
  return note.accidental === 'sharp' ? 1 : note.accidental === 'flat' ? -1 : 0;
}

// ——— Son ———

function playMelody(notes: ResolvedNote[]): void {
  notes.forEach((note, i) => playMidi(note.midi, BEAT * 0.9, i * BEAT));
}

function next(): void {
  if (step !== 'done' || position >= SERIES_LENGTH - 1) return;
  position++;
  clearButtons();
  newQuestion();
}

for (const select of [clefEl, keysEl, intervalsEl, directionEl, maxKeyEl]) select.addEventListener('change', newSeries);
newSeriesEl.addEventListener('click', newSeries);
nextEl.addEventListener('click', next);
playSourceEl.addEventListener('click', () => playMelody(source));
playTargetEl.addEventListener('click', () => playMelody(target));

await loadStaffFonts();
newSeries();
