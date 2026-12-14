import './style.css';
import { playMidi } from './audio';
import {
  MODES, MODE_COLOR, MODE_NAMES, MODE_SETS, buildMode, characteristicNotes, generateModeQuestion, modeLabel, modeOctave,
  modeSteps, parentTonic,
  type ModeName, type ModeQuestion, type ModeSet, type TonicSet,
} from './modal';
import { LETTERS, SOLFEGE, type Alteration, type Clef, type Letter } from './music';
import { signatureText } from './relativekeys';
import { scaleNoteName, type ScaleNote } from './scales';
import { loadStaffFonts, renderScaleStaff, type NoteState } from './staff';

const SERIES_LENGTH = 10;
const NOTE_TIME = 0.38;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const questionEl = $<HTMLParagraphElement>('question');
const staffEl = $<HTMLDivElement>('staff');
const messageEl = $<HTMLParagraphElement>('message');
const progressEl = $<HTMLParagraphElement>('progress');
const modeButtonsEl = $<HTMLDivElement>('mode-buttons');
const lettersEl = $<HTMLDivElement>('letters');
const alterationsEl = $<HTMLDivElement>('alterations');
const stepAlterationsEl = $<HTMLParagraphElement>('step-alterations');
const explanationEl = $<HTMLElement>('explanation');
const nextEl = $<HTMLButtonElement>('next');
const listenEl = $<HTMLButtonElement>('listen');
const exerciseEl = $<HTMLSelectElement>('mode');
const modesEl = $<HTMLSelectElement>('modes');
const tonicsEl = $<HTMLSelectElement>('tonics');
const clefEl = $<HTMLSelectElement>('clef');
const newSeriesEl = $<HTMLButtonElement>('new-series');

type Exercise = 'read' | 'ear' | 'parent';
type Step = 'mode' | 'letter' | 'alteration' | 'done';

let exercise: Exercise = 'read';
let question: ModeQuestion | null = null;
let notes: ScaleNote[] = [];
let step: Step = 'mode';
let errors = 0;
let questionErrors = 0;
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

const ordinal = (n: number) => (n === 1 ? '1er' : `${n}e`);
const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);
const stepsText = (mode: ModeName) => modeSteps(mode).map((s) => (s === 1 ? '½' : '1')).join(' ');

const modeButtons = new Map<ModeName, HTMLButtonElement>(
  MODES.map((mode) => [mode, makeButton(modeButtonsEl, capitalize(MODE_NAMES[mode]), () => onMode(mode))]),
);
const letterButtons = new Map<Letter, HTMLButtonElement>(
  LETTERS.map((letter) => [letter, makeButton(lettersEl, SOLFEGE[letter], () => onLetter(letter))]),
);
const alterationButtons = new Map<Alteration, HTMLButtonElement>(
  ([-1, 0, 1] as Alteration[]).map((alteration) => [
    alteration,
    makeButton(alterationsEl, ['♭ Bémol', 'Sans altération', '♯ Dièse'][alteration + 1], () => onAlteration(alteration)),
  ]),
);

// Aide-mémoire : les sept modes.
$<HTMLTableSectionElement>('memo-rows').append(...MODES.map((mode, i) => {
  const row = el('tr');
  row.append(
    el('td', '', capitalize(MODE_NAMES[mode])),
    el('td', '', ordinal(i + 1)),
    el('td', '', stepsText(mode)),
    el('td', '', capitalize(MODE_COLOR[mode].description)),
  );
  return row;
}));

// ——— Séries ———

function newSeries(): void {
  exercise = exerciseEl.value as Exercise;
  document.body.dataset.mode = exercise;
  position = 0;
  successes = 0;
  question = null;
  newSeriesEl.classList.remove('pulse');
  newQuestion(false);
}

function chosenModes(): ModeName[] {
  const modes = MODE_SETS[modesEl.value as ModeSet];
  return exercise === 'parent' ? modes.filter((m) => m !== 'ionian') : modes; // l'ionien est sa propre gamme mère
}

function newQuestion(play: boolean): void {
  question = generateModeQuestion(chosenModes(), tonicsEl.value as TonicSet, question);
  notes = buildMode(question.tonic, question.mode, modeOctave(clefEl.value as Clef, question.tonic));
  errors = 0;
  questionErrors = 0;
  for (const button of [...modeButtons.values(), ...letterButtons.values(), ...alterationButtons.values()]) {
    button.classList.remove('found', 'good', 'bad');
  }
  const tonic = scaleNoteName(question.tonic);
  if (exercise === 'parent') {
    step = 'letter';
    questionEl.textContent = `${capitalize(modeLabel(question.tonic, question.mode))} utilise les notes de quelle gamme majeure ?`;
    say('Choisis d’abord le nom de la tonique de la gamme mère.');
  } else {
    step = 'mode';
    questionEl.textContent = exercise === 'read' ? `Quel est ce mode sur ${tonic} ?` : `Quel mode entends-tu, sur ${tonic} ?`;
    say(exercise === 'read' ? 'Lis les notes de la gamme, puis choisis le mode.' : 'Écoute la gamme (montée, descente, puis l’accord de la tonique).');
  }
  render();
  if (play && exercise === 'ear') playMode();
}

function render(): void {
  if (!question) return;
  const done = step === 'done';
  const chars = characteristicNotes(question.tonic, question.mode);
  staffEl.hidden = exercise === 'ear' && !done;
  if (!staffEl.hidden) {
    renderScaleStaff(staffEl, clefEl.value as Clef, notes.map((note) => {
      const characteristic = chars.some((c) => c.letter === note.letter);
      const state: NoteState = !done ? 'pending' : characteristic ? 'corrected' : 'correct';
      return { ...note, revealed: true, state, label: done ? scaleNoteName(note) : undefined };
    }));
  }

  const allowed = chosenModes();
  for (const [mode, button] of modeButtons) {
    button.hidden = !allowed.includes(mode);
    button.disabled = step !== 'mode';
  }
  if (exercise === 'parent') {
    const answer = parentTonic(question.tonic, question.mode)!;
    for (const [letter, button] of letterButtons) {
      button.disabled = step !== 'letter';
      button.classList.toggle('found', step !== 'letter' && letter === answer.letter);
    }
    stepAlterationsEl.hidden = alterationsEl.hidden = step === 'letter';
    for (const [alteration, button] of alterationButtons) {
      button.disabled = step !== 'alteration';
      button.classList.toggle('found', done && alteration === answer.alteration);
    }
  }

  explanationEl.hidden = !done;
  if (done) renderExplanation();
  nextEl.hidden = !done || position >= SERIES_LENGTH - 1;
  progressEl.textContent = `Question ${position + 1} / ${SERIES_LENGTH} · réussies du premier coup : ${successes}`;
}

function mistake(button: HTMLButtonElement, text: string): void {
  errors++;
  questionErrors++;
  flash(button, 'bad');
  say(text, 'bad');
  render();
}

function finish(text: string): void {
  step = 'done';
  if (questionErrors === 0) successes++;
  const last = position >= SERIES_LENGTH - 1;
  say(text + (last ? ` Série terminée : ${successes} / ${SERIES_LENGTH} du premier coup.` : ''), 'good');
  if (last) newSeriesEl.classList.add('pulse');
  render();
  setTimeout(() => (last ? newSeriesEl : nextEl).focus());
}

// ——— Reconnaître le mode ———

function thirdQuality(): 'majeure' | 'mineure' {
  return MODE_COLOR[question!.mode].reference === 'major' ? 'majeure' : 'mineure';
}

function onMode(mode: ModeName): void {
  if (!question || step !== 'mode') return;
  const button = modeButtons.get(mode)!;
  if (mode !== question.mode) {
    const color = MODE_COLOR[question.mode];
    const reference = color.reference === 'major' ? 'majeure' : 'mineure';
    const third = `${scaleNoteName(notes[0])}–${scaleNoteName(notes[2])}`;
    const second = color.changes
      ? `par rapport à la gamme ${reference} de ${scaleNoteName(question.tonic)}, ${color.changes.includes('et') ? 'les notes qui changent' : 'la note qui change'} : ${color.changes}`
      : `aucune note ne change par rapport à la gamme ${reference} de ${scaleNoteName(question.tonic)}`;
    mistake(button, exercise === 'ear'
      ? (errors >= 1
        ? `Non. Indice : le mode sonne ${color.reference === 'major' ? 'majeur' : 'mineur'} ; ${second}.`
        : 'Non. Écoute la tierce : le mode sonne-t-il plutôt majeur ou mineur ?')
      : (errors >= 1
        ? `Non. Indice : la tierce est ${thirdQuality()} ; ${second}.`
        : `Non. Regarde la tierce (${third}) : majeure ou mineure ? Puis compare avec la gamme majeure ou mineure de ${scaleNoteName(question.tonic)}.`));
    return;
  }
  flash(button, 'good');
  finish(`Oui : ${modeLabel(question.tonic, question.mode)}.`);
  if (exercise === 'read') playMode();
}

// ——— Trouver la gamme mère ———

function onLetter(letter: Letter): void {
  if (!question || step !== 'letter') return;
  const answer = parentTonic(question.tonic, question.mode)!;
  const button = letterButtons.get(letter)!;
  if (letter !== answer.letter) {
    const degree = MODES.indexOf(question.mode) + 1;
    const start = LETTERS.indexOf(question.tonic.letter);
    // Le chemin le plus court vers la tonique majeure : descendre de (degré − 1) notes, ou monter de (8 − degré).
    const up = 8 - degree < degree - 1;
    const steps = up ? 8 - degree : degree - 1;
    const path = Array.from({ length: steps }, (_, i) => SOLFEGE[LETTERS[(start + (up ? i : -i) + 70) % 7]]);
    mistake(button, errors >= 1
      ? `Non. Indice : ${up ? 'monte' : 'descends'} de ${steps} note${steps > 1 ? 's' : ''} depuis ${SOLFEGE[question.tonic.letter]} : ${path.join(', ')}, …`
      : `Non. Le ${MODE_NAMES[question.mode]} commence sur le ${ordinal(degree)} degré de sa gamme majeure : cherche la gamme majeure dont ${scaleNoteName(question.tonic)} est la ${ordinal(degree).replace('1er', '1re')} note.`);
    return;
  }
  flash(button, 'good');
  errors = 0;
  step = 'alteration';
  say(`Oui, ${SOLFEGE[letter]}. Avec quelle altération ?`, 'good');
  render();
}

function onAlteration(alteration: Alteration): void {
  if (!question || step !== 'alteration') return;
  const answer = parentTonic(question.tonic, question.mode)!;
  const button = alterationButtons.get(alteration)!;
  if (alteration !== answer.alteration) {
    mistake(button, errors >= 1
      ? `Non. Indice : la gamme mère a pour armure ${signatureText(question.parent)}.`
      : 'Non. Les notes du mode sont celles de la gamme mère : regarde les altérations sur la portée.');
    return;
  }
  flash(button, 'good');
  finish(`Bravo : ${modeLabel(question.tonic, question.mode)} utilise les notes de ${scaleNoteName(answer)} majeur.`);
  playMode();
}

// ——— Explication ———

function renderExplanation(): void {
  if (!question) return;
  const { tonic, mode, parent } = question;
  const color = MODE_COLOR[mode];
  const chars = characteristicNotes(tonic, mode);
  const parentName = `${scaleNoteName(parentTonic(tonic, mode)!)} majeur`;
  const degree = MODES.indexOf(mode) + 1;

  const ladder = el('div', 'ladder');
  const steps = modeSteps(mode);
  notes.forEach((note, i) => {
    if (i > 0) ladder.append(el('span', steps[i - 1] === 1 ? 'gap half' : 'gap', steps[i - 1] === 1 ? '½ ton' : '1 ton'));
    const characteristic = chars.some((c) => c.letter === note.letter);
    ladder.append(el('span', characteristic ? 'degree characteristic' : 'degree', scaleNoteName(note)));
  });

  const reference = color.reference === 'major' ? 'majeure' : 'mineure';
  const charText = chars.length
    ? ` : ${chars.map(scaleNoteName).join(' et ')} (en orange) au lieu de ${chars.map((c) => scaleNoteName({ letter: c.letter, alteration: c.alteration + (color.changes.includes('haussée') ? -1 : 1) })).join(' et ')} dans la gamme ${reference} de ${scaleNoteName(tonic)}`
    : '';
  explanationEl.replaceChildren(
    el('h3', '', capitalize(modeLabel(tonic, mode))),
    ladder,
    el('p', '', `La tierce ${scaleNoteName(notes[0])}–${scaleNoteName(notes[2])} est ${thirdQuality()} : le mode sonne ${color.reference === 'major' ? 'majeur' : 'mineur'}. ${capitalize(color.description)}${charText}.`),
    el('p', '', mode === 'ionian'
      ? `C'est la gamme de ${parentName} elle-même, armure ${signatureText(parent)}.`
      : `Gamme mère : ${parentName}, armure ${signatureText(parent)}. ${capitalize(modeLabel(tonic, mode))} reprend ses notes en partant de son ${ordinal(degree)} degré, ${scaleNoteName(tonic)}.`),
  );
}

// ——— Son ———

function playMode(): void {
  const sequence = [...notes, ...notes.slice(0, -1).reverse()];
  sequence.forEach((note, i) => playMidi(note.midi, NOTE_TIME * 0.95, i * NOTE_TIME));
  const at = sequence.length * NOTE_TIME + 0.1;
  [notes[0], notes[2], notes[4]].forEach((note) => playMidi(note.midi, 1.6, at));
}

function next(): void {
  if (step !== 'done' || position >= SERIES_LENGTH - 1) return;
  position++;
  newQuestion(true);
}

for (const select of [exerciseEl, modesEl, tonicsEl, clefEl]) select.addEventListener('change', newSeries);
newSeriesEl.addEventListener('click', () => { newSeries(); if (exercise === 'ear') playMode(); });
nextEl.addEventListener('click', next);
listenEl.addEventListener('click', playMode);

await loadStaffFonts();
newSeries();
