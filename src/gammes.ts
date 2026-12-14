import './style.css';
import { playMidi } from './audio';
import { tonesText } from './intervals';
import { SOLFEGE, keySignatureLabel, type Clef } from './music';
import {
  SCALE_STEPS, SCALE_TYPES, generateScale, scaleName, scaleNoteName, scaleSummary,
  type ScaleExercise, type ScaleNote, type ScaleType,
} from './scales';
import { loadStaffFonts, renderScaleStaff, type NoteState, type ScaleStaffNote } from './staff';

const SERIES_LENGTH = 5;
const LAST_DEGREE = 6; // on demande les degrés 2 à 7 (index 1 à 6) ; l'octave reprend la tonique

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const nameEl = $<HTMLHeadingElement>('scale-name');
const staffEl = $<HTMLDivElement>('scale-staff');
const ladderEl = $<HTMLDivElement>('ladder');
const messageEl = $<HTMLParagraphElement>('message');
const progressEl = $<HTMLParagraphElement>('progress');
const answersEl = $<HTMLDivElement>('answers');
const summaryEl = $<HTMLElement>('summary');
const listenEl = $<HTMLButtonElement>('listen');
const nextEl = $<HTMLButtonElement>('next');
const clefEl = $<HTMLSelectElement>('clef');
const typesEl = $<HTMLSelectElement>('types');
const maxEl = $<HTMLSelectElement>('max-accidentals');
const structureEl = $<HTMLInputElement>('structure');
const newSeriesEl = $<HTMLButtonElement>('new-series');

const answerButtons = [...answersEl.querySelectorAll<HTMLButtonElement>('button')];

let exercise: ScaleExercise | null = null;
let position = 0; // index de la gamme dans la série
let current = 1; // degré à trouver (index dans exercise.notes)
let degreeErrors: number[] = [];
let totalErrors = 0;
let firstTry = 0; // gammes construites sans erreur

const done = () => current > LAST_DEGREE;

function say(text: string, kind: 'good' | 'bad' | 'info' = 'info'): void {
  messageEl.textContent = text;
  messageEl.dataset.kind = kind;
}

function flash(button: HTMLButtonElement, kind: 'good' | 'bad'): void {
  button.classList.remove('good', 'bad');
  void button.offsetWidth; // relance l'animation
  button.classList.add(kind);
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function chosenTypes(): ScaleType[] {
  return typesEl.value === 'all' ? SCALE_TYPES : [typesEl.value as ScaleType];
}

function newSeries(): void {
  position = 0;
  totalErrors = 0;
  firstTry = 0;
  newSeriesEl.classList.remove('pulse');
  newScale();
}

function newScale(): void {
  exercise = generateScale(clefEl.value as Clef, chosenTypes(), Number(maxEl.value), exercise);
  current = 1;
  degreeErrors = exercise.notes.map(() => 0);
  answerButtons.forEach((b) => b.classList.remove('good', 'bad'));
  say(`Quelle altération pour ${SOLFEGE[exercise.notes[1].letter]} ?`);
  render();
}

function stateOf(index: number): NoteState {
  if (index === 0) return 'pending';
  if (done() || index < current) return degreeErrors[index] === 0 ? 'correct' : 'corrected';
  return index === current ? 'current' : 'pending';
}

function render(): void {
  if (!exercise) return;
  const { notes } = exercise;
  nameEl.textContent = `Gamme de ${scaleName(exercise)}`;

  // La tonique et l'octave sont données ; les autres degrés se dévoilent au fil des réponses.
  const revealed = (i: number) => i === 0 || i === 7 || i < current;
  renderScaleStaff(staffEl, clefEl.value as Clef, notes.map((note, i): ScaleStaffNote => ({
    ...note,
    revealed: revealed(i),
    state: stateOf(i),
    label: (i > 0 && i < current) || done() ? scaleNoteName(note) : undefined,
  })));

  renderLadder(notes, revealed);
  answerButtons.forEach((b) => { b.disabled = done(); });
  summaryEl.hidden = !done();
  listenEl.hidden = !done();
  nextEl.hidden = !done() || position >= SERIES_LENGTH - 1;
  progressEl.textContent = `Gamme ${position + 1} / ${SERIES_LENGTH} · erreurs : ${totalErrors}`;
  if (done()) renderSummary();
}

/** La suite des degrés avec les écarts attendus : c'est la « formule » de la gamme. */
function renderLadder(notes: ScaleNote[], revealed: (i: number) => boolean): void {
  ladderEl.hidden = !structureEl.checked;
  const steps = SCALE_STEPS[exercise!.type];
  const items: HTMLElement[] = [];
  notes.forEach((note, i) => {
    if (i > 0) {
      const semis = steps[i - 1];
      const text = semis === 3 ? '1 ton ½' : tonesText(semis); // version courte pour tenir sur une ligne
      items.push(el('span', semis === 1 ? 'gap half' : semis === 3 ? 'gap wide' : 'gap', text));
    }
    const chip = el('span', i === current && !done() ? 'degree current' : 'degree',
      revealed(i) ? scaleNoteName(note) : `${SOLFEGE[note.letter]} ?`);
    items.push(chip);
  });
  ladderEl.replaceChildren(...items);
}

function onAnswer(alteration: number, button: HTMLButtonElement): void {
  if (!exercise || done()) return;
  const notes = exercise.notes;
  const note = notes[current];
  const previous = notes[current - 1];

  if (alteration !== note.alteration) {
    degreeErrors[current]++;
    totalErrors++;
    flash(button, 'bad');
    const needed = SCALE_STEPS[exercise.type][current - 1];
    const naturalGap = (note.midi - note.alteration) - previous.midi;
    const hint = degreeErrors[current] >= 2
      ? ` Sans altération, ${scaleNoteName(previous)} – ${SOLFEGE[note.letter]} fait ${tonesText(naturalGap)}.`
      : '';
    say(`Non. Entre ${scaleNoteName(previous)} et ${SOLFEGE[note.letter]}, il faut ${tonesText(needed)}.${hint}`, 'bad');
    render();
    return;
  }

  flash(button, 'good');
  playMidi(note.midi, 0.8);
  current++;
  if (done()) {
    finish();
  } else {
    say(`Oui, ${scaleNoteName(note)}. Et pour ${SOLFEGE[notes[current].letter]} ?`, 'good');
  }
  render();
}

function finish(): void {
  if (!exercise) return;
  if (degreeErrors.every((e) => e === 0)) firstTry++;
  const last = position >= SERIES_LENGTH - 1;
  const all = exercise.notes.map(scaleNoteName).join(' ');
  say(`Bravo ! ${all}.${last ? ` Série terminée : ${firstTry} / ${SERIES_LENGTH} gammes sans erreur.` : ''}`, 'good');
  if (last) newSeriesEl.classList.add('pulse');
  playScale();
  setTimeout(() => (last ? newSeriesEl : nextEl).focus());
}

/** Lien entre la gamme et son armure, et rôle des degrés haussés en mineur. */
function renderSummary(): void {
  if (!exercise) return;
  const { keyNotes, raised } = scaleSummary(exercise);
  const label = keySignatureLabel(exercise.key);
  const parts: HTMLElement[] = [el('h3', '', `À retenir sur ${scaleName(exercise)}`)];
  const p = (text: string) => parts.push(el('p', '', text));

  p(keyNotes.length > 0
    ? `Son armure : ${keyNotes.join(' ')} (${label}).`
    : `Son armure n'a aucune altération (${label}).`);

  // Une note haussée qui perd son bémol devient bécarre : on l'écrit pour que ce soit visible.
  const raisedNames = raised.map((name) => (/[♯♭]$/.test(name) ? name : `${name}♮`)).join(' ');
  switch (exercise.type) {
    case 'major':
      p('Les altérations de la gamme majeure sont exactement celles de son armure.');
      break;
    case 'natural-minor':
      p('La mineure naturelle garde l\'armure telle quelle : ce sont les mêmes notes que sa relative majeure, en partant du 6e degré.');
      break;
    case 'harmonic-minor':
      p(`La mineure harmonique hausse en plus le 7e degré d'un demi-ton : ${raisedNames}. `
        + 'Il devient la sensible, à ½ ton de la tonique, et laisse un écart d\'1 ton et demi avec le 6e degré.');
      break;
    case 'melodic-minor':
      p(`La mineure mélodique hausse en plus les 6e et 7e degrés en montant : ${raisedNames}. `
        + 'En descendant, on joue en général la mineure naturelle.');
      break;
  }
  summaryEl.replaceChildren(...parts);
}

function playScale(): void {
  exercise?.notes.forEach((note, i) => playMidi(note.midi, 0.6, i * 0.35));
}

function next(): void {
  if (!done() || position >= SERIES_LENGTH - 1) return;
  position++;
  newScale();
}

for (const button of answerButtons) {
  button.addEventListener('click', () => onAnswer(Number(button.dataset.alteration), button));
}
clefEl.addEventListener('change', newSeries);
typesEl.addEventListener('change', newSeries);
maxEl.addEventListener('change', newSeries);
structureEl.addEventListener('change', render);
newSeriesEl.addEventListener('click', newSeries);
listenEl.addEventListener('click', playScale);
nextEl.addEventListener('click', next);

await loadStaffFonts();
newSeries();
