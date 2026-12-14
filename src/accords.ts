import './style.css';
import { playMidi } from './audio';
import {
  CHORD_TYPE_LABELS, CHORD_TYPE_NAMES, FAMILY_TYPES, INVERSION_NAMES, TONE_NAMES, chordName, figuredBass,
  generateChord,
  type ChordExercise, type ChordFamily, type ChordType,
} from './chords';
import { intervalBetween, intervalName, tonesText, type Quality } from './intervals';
import { LETTERS, SOLFEGE, noteName, type Clef, type Letter } from './music';
import { loadStaffFonts, renderChordStaff } from './staff';

const SERIES_LENGTH = 10;

/** Composition de chaque type, pour l'explication. */
const COMPOSITION: Record<ChordType, string> = {
  major: 'tierce majeure + tierce mineure, quinte juste',
  minor: 'tierce mineure + tierce majeure, quinte juste',
  diminished: 'deux tierces mineures, quinte diminuée',
  augmented: 'deux tierces majeures, quinte augmentée',
  dominant7: 'accord majeur + septième mineure',
  major7: 'accord majeur + septième majeure',
  minor7: 'accord mineur + septième mineure',
  'half-diminished7': 'accord diminué + septième mineure',
  diminished7: 'accord diminué + septième diminuée, soit trois tierces mineures',
};

const QUALITY_SHORT: Record<Quality, string> = { dim: 'dim', min: 'm', maj: 'M', perfect: 'J', aug: 'aug' };

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const staffEl = $<HTMLDivElement>('chord-staff');
const messageEl = $<HTMLParagraphElement>('message');
const progressEl = $<HTMLParagraphElement>('progress');
const rootsEl = $<HTMLDivElement>('roots');
const typesEl = $<HTMLDivElement>('types');
const inversionsEl = $<HTMLDivElement>('inversion-buttons');
const stepTypesEl = $<HTMLParagraphElement>('step-types');
const stepInversionsEl = $<HTMLParagraphElement>('step-inversions');
const explanationEl = $<HTMLElement>('explanation');
const nextEl = $<HTMLButtonElement>('next');
const listenEl = $<HTMLButtonElement>('listen');
const clefEl = $<HTMLSelectElement>('clef');
const familyEl = $<HTMLSelectElement>('family');
const inversionsOptionEl = $<HTMLInputElement>('inversions');
const newSeriesEl = $<HTMLButtonElement>('new-series');

type Step = 'root' | 'type' | 'inversion' | 'done';

let chord: ChordExercise | null = null;
let step: Step = 'root';
let errors = 0; // erreurs sur l'étape en cours
let chordErrors = 0; // erreurs sur l'accord en cours
let totalErrors = 0;
let firstTry = 0;
let position = 0;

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

const rootButtons = new Map<Letter, HTMLButtonElement>(
  LETTERS.map((letter) => [letter, makeButton(rootsEl, SOLFEGE[letter], () => onRoot(letter))]),
);
const typeButtons = new Map<ChordType, HTMLButtonElement>(
  FAMILY_TYPES.all.map((type) => [type, makeButton(typesEl, CHORD_TYPE_LABELS[type], () => onType(type))]),
);
const inversionButtons = INVERSION_NAMES.map((name, i) => makeButton(inversionsEl, name, () => onInversion(i)));

function flash(button: HTMLButtonElement, kind: 'good' | 'bad'): void {
  button.classList.remove('good', 'bad');
  void button.offsetWidth; // relance l'animation
  button.classList.add(kind);
}

function say(text: string, kind: 'good' | 'bad' | 'info' = 'info'): void {
  messageEl.textContent = text;
  messageEl.dataset.kind = kind;
}

const types = () => FAMILY_TYPES[familyEl.value as ChordFamily];
const rootName = (c: ChordExercise) => noteName(c.tones[0]);

function newSeries(): void {
  position = 0;
  totalErrors = 0;
  firstTry = 0;
  newSeriesEl.classList.remove('pulse');
  newChord();
}

function newChord(play = false): void {
  chord = generateChord(clefEl.value as Clef, types(), inversionsOptionEl.checked, chord);
  step = 'root';
  errors = 0;
  chordErrors = 0;
  for (const button of [...rootButtons.values(), ...typeButtons.values(), ...inversionButtons]) {
    button.classList.remove('found', 'good', 'bad');
  }
  say("Quelle est la fondamentale de l'accord ?");
  render();
  if (play) listen();
}

function render(): void {
  if (!chord) return;
  const done = step === 'done';
  renderChordStaff(staffEl, clefEl.value as Clef, chord.notes, done ? (chordErrors === 0 ? 'correct' : 'corrected') : 'pending');

  for (const [letter, button] of rootButtons) {
    button.disabled = step !== 'root';
    button.classList.toggle('found', step !== 'root' && letter === chord.root.letter);
  }

  const showTypes = step !== 'root';
  stepTypesEl.hidden = typesEl.hidden = !showTypes;
  for (const [type, button] of typeButtons) {
    button.hidden = !types().includes(type);
    button.disabled = step !== 'type';
    button.classList.toggle('found', (step === 'inversion' || done) && type === chord.type);
  }

  const showInversions = inversionsOptionEl.checked && (step === 'inversion' || done);
  stepInversionsEl.hidden = inversionsEl.hidden = !showInversions;
  inversionButtons.forEach((button, i) => {
    button.hidden = i >= chord!.tones.length;
    button.disabled = step !== 'inversion';
    button.classList.toggle('found', done && i === chord!.inversion);
  });

  explanationEl.hidden = !done;
  if (done) renderExplanation();
  nextEl.hidden = !done || position >= SERIES_LENGTH - 1;
  progressEl.textContent = `Accord ${position + 1} / ${SERIES_LENGTH} · erreurs : ${totalErrors}`;
}

function mistake(button: HTMLButtonElement, text: string): void {
  errors++;
  chordErrors++;
  totalErrors++;
  flash(button, 'bad');
  say(text, 'bad');
  render();
}

function advance(button: HTMLButtonElement, next: Step, text: string): void {
  flash(button, 'good');
  errors = 0;
  step = next;
  if (next === 'done') finish();
  else say(text, 'good');
  render();
}

function onRoot(letter: Letter): void {
  if (!chord || step !== 'root') return;
  const button = rootButtons.get(letter)!;
  if (letter !== chord.root.letter) {
    mistake(button, errors >= 1
      ? 'Non. Indice : la fondamentale est la note qui a une tierce puis une quinte au-dessus d\'elle, en empilant les notes de l\'accord.'
      : 'Non. Range les notes en tierces : la plus grave de cet empilement est la fondamentale.');
    return;
  }
  advance(button, 'type', `Oui, ${rootName(chord)}. Quel est le type de l'accord ?`);
}

function onType(type: ChordType): void {
  if (!chord || step !== 'type') return;
  const button = typeButtons.get(type)!;
  if (type !== chord.type) {
    const [root, third] = chord.tones;
    const lowThird = intervalBetween(root, third)!;
    mistake(button, errors >= 1
      ? `Non. Indice : de ${noteName(root)} à ${noteName(third)}, il y a ${tonesText(lowThird.semitones)} (${intervalName(lowThird)}).`
      : 'Non. Regarde les tierces : de la fondamentale à la tierce, puis de la tierce à la quinte.');
    return;
  }
  const next: Step = inversionsOptionEl.checked ? 'inversion' : 'done';
  advance(button, next, `Oui, ${chordName(chord)}. Dans quelle position est-il ?`);
}

function onInversion(inversion: number): void {
  if (!chord || step !== 'inversion') return;
  const button = inversionButtons[inversion];
  if (inversion !== chord.inversion) {
    mistake(button, errors >= 1
      ? `Non. Indice : la basse est ${noteName(chord.notes[0])}. Quelle note de l'accord est-ce ?`
      : "Non. Regarde quelle note de l'accord est à la basse, la plus grave.");
    return;
  }
  advance(button, 'done', '');
}

function finish(): void {
  if (!chord) return;
  if (chordErrors === 0) firstTry++;
  const last = position >= SERIES_LENGTH - 1;
  const where = inversionsOptionEl.checked ? `, ${INVERSION_NAMES[chord.inversion].toLowerCase()}` : '';
  const notes = chord.notes.map(noteName).join(' ');
  say(`Bravo : ${chordName(chord)}${where} (${notes}).`
    + (last ? ` Série terminée : ${firstTry} / ${SERIES_LENGTH} du premier coup.` : ''), 'good');
  if (last) newSeriesEl.classList.add('pulse');
  listen();
  setTimeout(() => (last ? newSeriesEl : nextEl).focus());
}

/** Explication pas à pas : empiler en tierces, lire les intervalles, repérer la basse, construire. */
function renderExplanation(): void {
  if (!chord) return;
  const { tones, notes, type, inversion } = chord;
  const parts: HTMLElement[] = [el('h3', '', 'Comment analyser cet accord')];
  const block = (title: string, ...content: (HTMLElement | string)[]) => {
    const div = el('div', 'explain-step');
    div.append(el('h4', '', title), ...content.map((c) => (typeof c === 'string' ? el('p', '', c) : c)));
    parts.push(div);
  };

  // 1. L'empilement en tierces, avec la qualité de chaque tierce.
  const ladder = el('div', 'ladder');
  tones.forEach((tone, i) => {
    if (i > 0) {
      const third = intervalBetween(tones[i - 1], tone)!;
      ladder.append(el('span', 'gap', `3ce ${QUALITY_SHORT[third.quality]}`));
    }
    ladder.append(el('span', 'degree', noteName(tone)));
  });
  block('1. La fondamentale',
    'On range les notes en tierces superposées :',
    ladder,
    `La plus grave de cet empilement, ${noteName(tones[0])}, est la fondamentale.`
      + (inversion > 0 ? ` Sur la portée, la basse est ${noteName(notes[0])} : l'accord est renversé.` : ''));

  // 2. Le type, à partir des tierces et de la quinte (et de la septième).
  const thirds = tones.slice(1).map((tone, i) => `${intervalName(intervalBetween(tones[i], tone)!)} (${noteName(tones[i])}–${noteName(tone)})`);
  const fifth = intervalBetween(tones[0], tones[2])!;
  const seventh = tones[3] && intervalBetween(tones[0], tones[3]);
  block('2. Le type',
    `${capitalize(thirds.join(', puis '))}. De la fondamentale à la quinte : ${intervalName(fifth)}`
      + (seventh ? ` ; à la septième : ${intervalName(seventh)}.` : '.'),
    `C'est un accord ${CHORD_TYPE_NAMES[type]} : ${COMPOSITION[type]}.`);

  // 3. La position, d'après la note à la basse.
  if (inversionsOptionEl.checked) {
    block('3. La position',
      `La basse est ${noteName(notes[0])}, la ${TONE_NAMES[inversion]} de l'accord : `
        + `${INVERSION_NAMES[inversion].toLowerCase()} (chiffrage ${figuredBass(tones.length, inversion)}).`);
  }

  // 4. Comment construire l'accord.
  const steps = tones.slice(1).map((tone, i) => `une ${intervalName(intervalBetween(tones[i], tone)!)} (${noteName(tone)})`);
  let build = `Pour construire ${chordName(chord)} : pars de ${noteName(tones[0])}, puis ajoute ${steps.join(', puis ')}.`;
  if (inversion > 0) {
    build += ` Pour le ${INVERSION_NAMES[inversion].toLowerCase()}, mets la ${TONE_NAMES[inversion]} (${noteName(tones[inversion])}) à la basse : ${notes.map(noteName).join(' ')}.`;
  }
  block('Pour construire cet accord', build);

  explanationEl.replaceChildren(...parts);
}

function capitalize(text: string): string {
  return text[0].toUpperCase() + text.slice(1);
}

function listen(): void {
  if (!chord) return;
  // Arpège puis accord plaqué.
  chord.notes.forEach((note, i) => playMidi(note.midi, 0.6, i * 0.25));
  const at = chord.notes.length * 0.25 + 0.15;
  chord.notes.forEach((note) => playMidi(note.midi, 1.6, at));
}

function next(): void {
  if (step !== 'done' || position >= SERIES_LENGTH - 1) return;
  position++;
  newChord(true);
}

clefEl.addEventListener('change', newSeries);
familyEl.addEventListener('change', newSeries);
inversionsOptionEl.addEventListener('change', newSeries);
newSeriesEl.addEventListener('click', newSeries);
listenEl.addEventListener('click', listen);
nextEl.addEventListener('click', next);

await loadStaffFonts();
newSeries();
