import './style.css';
import { playMidi } from './audio';
import { noteName } from './music';
import {
  CADENCE_EFFECT, CADENCE_NAMES, CADENCE_RULES, CADENCE_TYPES, INVERSION_WORDS, ROMAN, USED_DEGREES,
  generateProgression, rootOf,
  type CadenceType, type Chord, type Mode, type Progression, type ProgressionOptions,
} from './progressions';
import { keyName, signatureText } from './relativekeys';
import { loadStaffFonts, renderProgressionStaff, type NoteState } from './staff';

const SERIES_LENGTH = 10;
const CHORD_TIME = 1.0; // secondes par accord

const KEY_SETS: Record<string, ProgressionOptions['keys']> = {
  c: [{ key: 0, mode: 'major' }],
  major2: [-2, -1, 0, 1, 2].map((key) => ({ key, mode: 'major' })),
  all2: [-2, -1, 0, 1, 2].flatMap((key) => [{ key, mode: 'major' as Mode }, { key, mode: 'minor' as Mode }]),
  all4: [-4, -3, -2, -1, 0, 1, 2, 3, 4].flatMap((key) => [{ key, mode: 'major' as Mode }, { key, mode: 'minor' as Mode }]),
};
const TYPE_SETS: Record<string, CadenceType[]> = {
  basic: ['perfect', 'half', 'plagal'],
  all: CADENCE_TYPES,
};
const INVERSION_MARKS = ['', '⁶', '⁶₄'];

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const staffEl = $<HTMLDivElement>('staff');
const keyInfoEl = $<HTMLParagraphElement>('key-info');
const messageEl = $<HTMLParagraphElement>('message');
const progressEl = $<HTMLParagraphElement>('progress');
const degreesEl = $<HTMLDivElement>('degree-buttons');
const stepDegreesEl = $<HTMLParagraphElement>('step-degrees');
const typesEl = $<HTMLDivElement>('type-buttons');
const stepTypesEl = $<HTMLParagraphElement>('step-types');
const explanationEl = $<HTMLElement>('explanation');
const nextEl = $<HTMLButtonElement>('next');
const listenEl = $<HTMLButtonElement>('listen');
const modeEl = $<HTMLSelectElement>('mode');
const keysEl = $<HTMLSelectElement>('keys');
const typesOptionEl = $<HTMLSelectElement>('types');
const degreesOptionEl = $<HTMLInputElement>('degrees');
const newSeriesEl = $<HTMLButtonElement>('new-series');

type Exercise = 'read' | 'ear';
/** Étapes : degré du 3e accord, degré du 4e, puis cadence. */
type Step = 2 | 3 | 'type' | 'done';

let exercise: Exercise = 'read';
let phrase: Progression | null = null;
let step: Step = 'type';
let errors = 0; // sur l'étape en cours
let phraseErrors = 0;
let position = 0;
let successes = 0;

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

const degreeButtons = new Map<number, HTMLButtonElement>(
  USED_DEGREES.map((degree) => [degree, makeButton(degreesEl, ROMAN[degree], () => onDegree(degree))]),
);
const typeButtons = new Map<CadenceType, HTMLButtonElement>(
  CADENCE_TYPES.map((type) => [type, makeButton(typesEl, CADENCE_NAMES[type], () => onType(type))]),
);

const chordLabel = (chord: Chord) => ROMAN[chord.degree] + INVERSION_MARKS[chord.inversion];
const chordNotes = (chord: Chord) => chord.notes.map(noteName).join(' ');

// ——— Séries ———

function newSeries(): void {
  exercise = modeEl.value as Exercise;
  document.body.dataset.mode = exercise;
  position = 0;
  successes = 0;
  newSeriesEl.classList.remove('pulse');
  newPhrase(false);
}

function newPhrase(play: boolean): void {
  phrase = generateProgression({ keys: KEY_SETS[keysEl.value], types: TYPE_SETS[typesOptionEl.value] });
  step = exercise === 'read' && degreesOptionEl.checked ? 2 : 'type';
  errors = 0;
  phraseErrors = 0;
  for (const button of [...degreeButtons.values(), ...typeButtons.values()]) button.classList.remove('found', 'good', 'bad');
  if (step === 2) say('Quel est le degré du 3e accord (surligné) ?');
  else if (exercise === 'read') say('Quelle est la cadence formée par les deux derniers accords ?');
  else say('Écoute la phrase : comment se termine-t-elle ?');
  render();
  if (play) playPhrase();
}

function render(): void {
  if (!phrase) return;
  const done = step === 'done';
  const showStaff = exercise === 'read' || done;
  staffEl.hidden = !showStaff;
  if (showStaff) {
    const states: NoteState[] = phrase.chords.map((_, i) => {
      if (i === step) return 'current';
      if (done && i >= 2) return phraseErrors === 0 ? 'correct' : 'corrected';
      return 'pending';
    });
    let index = 0;
    renderProgressionStaff(staffEl, phrase.key, phrase.measures.map((measure) => measure.map((chord) => {
      const i = index++;
      const known = done || (typeof step === 'number' ? i < step && i >= 2 : step === 'type' && i >= 2 && degreesOptionEl.checked && exercise === 'read');
      return { notes: chord.notes, state: states[i], label: known ? chordLabel(chord) : undefined };
    })));
  }
  keyInfoEl.textContent = `Tonalité : ${keyName(phrase.key, phrase.mode)} · armure : ${signatureText(phrase.key)}`;

  const degreeStep = typeof step === 'number';
  stepDegreesEl.hidden = degreesEl.hidden = !degreeStep;
  for (const button of degreeButtons.values()) button.disabled = !degreeStep;
  stepTypesEl.hidden = typesEl.hidden = degreeStep;
  const allowed = TYPE_SETS[typesOptionEl.value];
  for (const [type, button] of typeButtons) {
    button.hidden = !allowed.includes(type);
    button.disabled = step !== 'type';
  }

  explanationEl.hidden = !done;
  if (done) renderExplanation();
  nextEl.hidden = !done || position >= SERIES_LENGTH - 1;
  progressEl.textContent = `Phrase ${position + 1} / ${SERIES_LENGTH} · réussies du premier coup : ${successes}`;
}

function mistake(button: HTMLButtonElement, text: string): void {
  errors++;
  phraseErrors++;
  flash(button, 'bad');
  say(text, 'bad');
  render();
}

// ——— Réponses ———

function onDegree(degree: number): void {
  if (!phrase || typeof step !== 'number') return;
  const chord = phrase.chords[step];
  const button = degreeButtons.get(degree)!;
  if (degree !== chord.degree) {
    mistake(button, errors >= 1
      ? `Non. Indice : la fondamentale de cet accord (${chordNotes(chord)}) est ${noteName(rootOf(chord))}.`
      : `Non. Range les notes en tierces pour trouver la fondamentale, puis cherche son rang dans la gamme de ${keyName(phrase.key, phrase.mode)}.`);
    return;
  }
  flash(button, 'good');
  errors = 0;
  for (const b of degreeButtons.values()) b.classList.remove('good', 'bad');
  if (step === 2) {
    step = 3;
    say(`Oui, ${ROMAN[degree]}. Et le degré du dernier accord ?`, 'good');
  } else {
    step = 'type';
    say(`Oui, ${ROMAN[degree]}. Quelle est donc la cadence ?`, 'good');
  }
  render();
}

function onType(type: CadenceType): void {
  if (!phrase || step !== 'type') return;
  const button = typeButtons.get(type)!;
  if (type !== phrase.type) {
    mistake(button, hint());
    return;
  }
  flash(button, 'good');
  step = 'done';
  if (phraseErrors === 0) successes++;
  const last = position >= SERIES_LENGTH - 1;
  say(`Oui : ${CADENCE_NAMES[type].toLowerCase()}.` + (last ? ` Série terminée : ${successes} / ${SERIES_LENGTH} du premier coup.` : ''), 'good');
  if (last) newSeriesEl.classList.add('pulse');
  render();
  setTimeout(() => (last ? newSeriesEl : nextEl).focus());
}

function hint(): string {
  if (!phrase) return '';
  const [a, b] = phrase.chords.slice(2);
  const effect = CADENCE_EFFECT[phrase.type];
  if (exercise === 'ear') {
    return errors >= 1
      ? `Non. Indice : la fin est ${effect} ; ${effect === 'conclusive' ? 'la phrase semble terminée' : 'on attend une suite'}.`
      : 'Non. Écoute la fin : la phrase semble-t-elle terminée, ou en suspens ?';
  }
  if (errors === 0) return `Non. Les deux derniers accords sont ${ROMAN[a.degree]} puis ${ROMAN[b.degree]} : relis les définitions.`;
  if (a.degree === 4 && b.degree === 0) {
    return `Non. Indice : V puis I ; regarde la note la plus grave de chaque accord : ${noteName(a.notes[0])} et ${noteName(b.notes[0])}. Sont-elles les fondamentales ?`;
  }
  return `Non. Indice : ${CADENCE_RULES[phrase.type]}.`;
}

// ——— Explication ———

function describeInversion(chord: Chord): string {
  const root = rootOf(chord);
  if (chord.inversion === 0) return `${ROMAN[chord.degree]} est à l'état fondamental (${noteName(root)}, la fondamentale, est à la basse)`;
  const tone = chord.inversion === 1 ? 'la tierce' : 'la quinte';
  return `${ROMAN[chord.degree]} est au ${INVERSION_WORDS[chord.inversion]} (${tone}, ${noteName(chord.notes[0])}, est à la basse)`;
}

function renderExplanation(): void {
  if (!phrase) return;
  const { chords, type, mode } = phrase;
  const ladder = el('div', 'ladder melody-ladder');
  chords.forEach((chord, i) => {
    if (i > 0) ladder.append(el('span', 'gap', '→'));
    const chip = el('span', i >= 2 ? 'degree answer' : 'degree');
    chip.append(chordLabel(chord), el('small', '', chordNotes(chord)));
    ladder.append(chip);
  });

  const [a, b] = chords.slice(2);
  const paragraphs = [
    `Les deux derniers accords forment la cadence : ${ROMAN[a.degree]} (${chordNotes(a)}) puis ${ROMAN[b.degree]} (${chordNotes(b)}).`,
  ];
  if (type === 'perfect' || type === 'imperfect') paragraphs.push(`${capitalize(describeInversion(a))} ; ${describeInversion(b)}.`);
  const effect = CADENCE_EFFECT[type];
  paragraphs.push(`${CADENCE_NAMES[type]} : ${CADENCE_RULES[type]}. Elle est ${effect} : ${effect === 'conclusive'
    ? 'la phrase semble terminée.'
    : type === 'deceptive' ? "l'oreille attendait I et la phrase repart." : 'la phrase reste en suspens, on attend une suite.'}`);
  const fifth = chords.find((c) => c.degree === 4);
  if (mode === 'minor' && fifth) {
    const leading = fifth.notes.find((n) => n.accidental);
    if (leading) paragraphs.push(`En mineur, l'accord de V contient la sensible haussée : ${noteName(leading)}, écrite avec un ${leading.accidental === 'natural' ? 'bécarre' : 'dièse'}.`);
  }

  explanationEl.replaceChildren(
    el('h3', '', 'La phrase'),
    ladder,
    ...paragraphs.map((text) => el('p', '', text)),
  );
}

function capitalize(text: string): string {
  return text[0].toUpperCase() + text.slice(1);
}

// ——— Son ———

function playPhrase(): void {
  phrase?.chords.forEach((chord, i) => {
    const at = i * CHORD_TIME;
    const last = i === phrase!.chords.length - 1;
    const length = last ? 1.8 : CHORD_TIME * 0.95;
    chord.notes.forEach((note) => playMidi(note.midi, length, at));
    playMidi(chord.notes[0].midi - 12, length, at); // basse
  });
}

function next(): void {
  if (step !== 'done' || position >= SERIES_LENGTH - 1) return;
  position++;
  newPhrase(true);
}

for (const select of [modeEl, keysEl, typesOptionEl, degreesOptionEl]) select.addEventListener('change', newSeries);
newSeriesEl.addEventListener('click', () => { newSeries(); if (exercise === 'ear') playPhrase(); });
nextEl.addEventListener('click', next);
listenEl.addEventListener('click', playPhrase);

await loadStaffFonts();
newSeries();
