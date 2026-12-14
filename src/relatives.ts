import './style.css';
import { playMidi } from './audio';
import { generateDictation, type Dictation } from './melody';
import {
  KEY_SIGNATURES, LETTERS, SOLFEGE, alterationWord, keyAlteration, noteName, resolveMeasure, staffIndex,
  type Alteration, type Clef, type Letter, type ResolvedNote,
} from './music';
import {
  alterationFromKey, answerFor, generateRelativeQuestion, keyName, letterOffset, other, relativePath, signatureText,
  tonicOf, type Direction, type Mode, type RelativeQuestion,
} from './relativekeys';
import { scaleNoteName } from './scales';
import { loadStaffFonts, renderIntervalStaff, renderStaff, type NoteState } from './staff';

const SERIES_LENGTH = 10;
const BEAT = 0.55;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const questionEl = $<HTMLParagraphElement>('question');
const pairStaffEl = $<HTMLDivElement>('pair-staff');
const melodyStaffEl = $<HTMLDivElement>('melody-staff');
const messageEl = $<HTMLParagraphElement>('message');
const progressEl = $<HTMLParagraphElement>('progress');
const lettersEl = $<HTMLDivElement>('letters');
const alterationsEl = $<HTMLDivElement>('alterations');
const stepAlterationsEl = $<HTMLParagraphElement>('step-alterations');
const modesEl = $<HTMLDivElement>('modes');
const explanationEl = $<HTMLElement>('explanation');
const nextEl = $<HTMLButtonElement>('next');
const listenEl = $<HTMLButtonElement>('listen');
const modeEl = $<HTMLSelectElement>('mode');
const maxEl = $<HTMLSelectElement>('max-accidentals');
const directionEl = $<HTMLSelectElement>('direction');
const clefEl = $<HTMLSelectElement>('clef');
const newSeriesEl = $<HTMLButtonElement>('new-series');

type Exercise = 'find' | 'melody';
type Step = 'letter' | 'alteration' | 'answer' | 'done';

let exercise: Exercise = 'find';
let question: RelativeQuestion | null = null;
let melody: Dictation | null = null;
let step: Step = 'letter';
let errors = 0; // sur l'étape en cours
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

const letterButtons = new Map<Letter, HTMLButtonElement>(
  LETTERS.map((letter) => [letter, makeButton(lettersEl, SOLFEGE[letter], () => onLetter(letter))]),
);
const alterationButtons = new Map<Alteration, HTMLButtonElement>(
  ([-1, 0, 1] as Alteration[]).map((alteration) => [
    alteration,
    makeButton(alterationsEl, ['♭ Bémol', 'Sans altération', '♯ Dièse'][alteration + 1], () => onAlteration(alteration)),
  ]),
);
const modeButtons = new Map<Mode, HTMLButtonElement>(
  (['major', 'minor'] as Mode[]).map((mode) => [mode, makeButton(modesEl, '', () => onMode(mode))]),
);

// Aide-mémoire : toutes les armures.
$<HTMLTableSectionElement>('memo-rows').append(...KEY_SIGNATURES.map((key) => {
  const row = el('tr');
  row.append(el('td', '', key === 0 ? 'aucune' : `${Math.abs(key)} ${key > 0 ? '♯' : '♭'}`), el('td', '', keyName(key, 'major')), el('td', '', keyName(key, 'minor')));
  return row;
}));

// ——— Séries ———

function newSeries(): void {
  exercise = modeEl.value as Exercise;
  document.body.dataset.mode = exercise;
  position = 0;
  successes = 0;
  question = null;
  newSeriesEl.classList.remove('pulse');
  newQuestion(false);
}

function newQuestion(play: boolean): void {
  question = generateRelativeQuestion(Number(maxEl.value), directionEl.value as Direction, question);
  errors = 0;
  questionErrors = 0;
  for (const button of [...letterButtons.values(), ...alterationButtons.values(), ...modeButtons.values()]) {
    button.classList.remove('found', 'good', 'bad');
  }
  if (exercise === 'find') {
    step = 'letter';
    const target = question.from === 'major' ? 'mineure' : 'majeure';
    questionEl.textContent = `Quelle est la relative ${target} de ${keyName(question.key, question.from)} ?`;
    say('Choisis d’abord le nom de la tonique.');
  } else {
    step = 'answer';
    melody = generateDictation({
      clef: clefEl.value as Clef,
      keys: [{ key: question.key, mode: question.from }],
      motion: 'thirds',
      measures: 2,
    });
    questionEl.textContent = `Cette mélodie est-elle en ${keyName(question.key, 'major')} ou en ${keyName(question.key, 'minor')} ?`;
    modeButtons.get('major')!.textContent = keyName(question.key, 'major');
    modeButtons.get('minor')!.textContent = keyName(question.key, 'minor');
    say('Les deux tonalités ont cette armure. Lis la mélodie (et écoute-la) pour décider.');
    if (play) playMelody();
  }
  render();
}

function render(): void {
  if (!question) return;
  const done = step === 'done';
  if (exercise === 'find') {
    for (const [letter, button] of letterButtons) {
      button.disabled = step !== 'letter';
      button.classList.toggle('found', step !== 'letter' && letter === answerFor(question).letter);
    }
    stepAlterationsEl.hidden = alterationsEl.hidden = step === 'letter';
    for (const [alteration, button] of alterationButtons) {
      button.disabled = step !== 'alteration';
      button.classList.toggle('found', done && alteration === answerFor(question).alteration);
    }
    pairStaffEl.hidden = !done;
    if (done) renderPairStaff();
  } else {
    for (const button of modeButtons.values()) button.disabled = done;
    renderMelodyStaff();
  }
  explanationEl.hidden = !done;
  if (done) {
    if (exercise === 'find') renderFindExplanation();
    else renderMelodyExplanation();
  }
  nextEl.hidden = !done || position >= SERIES_LENGTH - 1;
  progressEl.textContent = `Question ${position + 1} / ${SERIES_LENGTH} · réussies du premier coup : ${successes}`;
}

function finish(text: string, good: boolean): void {
  step = 'done';
  if (questionErrors === 0) successes++;
  const last = position >= SERIES_LENGTH - 1;
  say(text + (last ? ` Série terminée : ${successes} / ${SERIES_LENGTH} du premier coup.` : ''), good ? 'good' : 'bad');
  if (last) newSeriesEl.classList.add('pulse');
  render();
  setTimeout(() => (last ? newSeriesEl : nextEl).focus());
}

function mistake(button: HTMLButtonElement, text: string): void {
  errors++;
  questionErrors++;
  flash(button, 'bad');
  say(text, 'bad');
  render();
}

// ——— Trouver la relative ———

function onLetter(letter: Letter): void {
  if (!question || step !== 'letter') return;
  const answer = answerFor(question);
  const button = letterButtons.get(letter)!;
  const given = tonicOf(question.key, question.from);
  const down = question.from === 'major';
  if (letter !== answer.letter) {
    const names = [0, 1, 2].map((i) => SOLFEGE[letterOffset(given.letter, down ? -i : i)]);
    mistake(button, errors >= 1
      ? `Non. Indice : compte trois notes en ${down ? 'descendant' : 'montant'} depuis ${SOLFEGE[given.letter]} : ${names[0]}, ${names[1]}, …`
      : down
        ? 'Non. La relative mineure est sur le 6e degré de la gamme majeure, une tierce plus bas.'
        : 'Non. La relative majeure est sur le 3e degré de la gamme mineure, une tierce plus haut.');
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
  const answer = answerFor(question);
  const button = alterationButtons.get(alteration)!;
  if (alteration !== answer.alteration) {
    const inKey = keyAlteration(question.key, answer.letter) !== 0;
    mistake(button, errors >= 1
      ? `Non. Indice : ${SOLFEGE[answer.letter]} ${inKey ? `est à l'armure (${signatureText(question.key)})` : `n'est pas à l'armure (${signatureText(question.key)}) : il reste naturel`}.`
      : `Non. Les deux tonalités ont la même armure : regarde celle de ${keyName(question.key, question.from)}.`);
    return;
  }
  flash(button, 'good');
  finish(`Bravo : la relative de ${keyName(question.key, question.from)} est ${keyName(question.key, other(question.from))}.`, true);
  playPair();
}

/** Les deux toniques sur la portée, avec l'armure : la majeure, et la mineure une tierce plus bas. */
function pairNotes(): ResolvedNote[] {
  if (!question) return [];
  const major = tonicOf(question.key, 'major');
  const minor = tonicOf(question.key, 'minor');
  const majorIndex = staffIndex(major.letter, 4);
  const minorIndex = majorIndex - 2;
  const [majorNote] = resolveMeasure([{ letter: major.letter, octave: 4, accidental: null }], question.key);
  const [minorNote] = resolveMeasure([{ letter: minor.letter, octave: Math.floor(minorIndex / 7), accidental: null }], question.key);
  return question.from === 'major' ? [majorNote, minorNote] : [minorNote, majorNote];
}

function renderPairStaff(): void {
  if (!question) return;
  renderIntervalStaff(pairStaffEl, 'treble', pairNotes(), false, questionErrors === 0 ? 'correct' : 'corrected', question.key);
}

function renderFindExplanation(): void {
  if (!question) return;
  const from = question.from;
  const path = relativePath(question);
  const ladder = el('div', 'ladder');
  const gaps = from === 'major' ? ['½ ton', '1 ton'] : ['1 ton', '½ ton'];
  path.forEach((tonic, i) => {
    if (i > 0) ladder.append(el('span', gaps[i - 1] === '½ ton' ? 'gap half' : 'gap', `${from === 'major' ? '↘' : '↗'} ${gaps[i - 1]}`));
    ladder.append(el('span', 'degree', scaleNoteName(tonic)));
  });
  const answer = answerFor(question);
  const fromKey = alterationFromKey(question);
  explanationEl.replaceChildren(
    el('h3', '', 'Comment trouver la relative'),
    el('p', '', `${keyName(question.key, 'major')} et ${keyName(question.key, 'minor')} sont relatives : elles ont la même armure, ${signatureText(question.key)}, et donc les mêmes notes.`),
    el('p', '', from === 'major'
      ? `Depuis la tonique majeure, on descend de trois notes (6e degré de ${keyName(question.key, 'major')}) :`
      : `Depuis la tonique mineure, on monte de trois notes (3e degré de ${keyName(question.key, 'minor')}) :`),
    ladder,
    el('p', '', `Les deux toniques sont à une tierce mineure (1 ton ½). ${scaleNoteName(answer)} ${fromKey
      ? `prend le ${answer.alteration > 0 ? 'dièse' : 'bémol'} de l'armure.`
      : answer.alteration === 0 ? "n'est pas altéré par l'armure." : ''}`.trim()),
  );
}

function playPair(): void {
  if (!question) return;
  // L'accord de la tonique donnée, puis celui de sa relative.
  pairNotes().forEach((note, i) => {
    const third = (i === 0) === (question!.from === 'major') ? 4 : 3;
    [0, third, 7].forEach((interval) => playMidi(note.midi + interval, 1.1, i * 1.3));
  });
}

// ——— Majeur ou mineur ? ———

function onMode(mode: Mode): void {
  if (!question || step !== 'answer') return;
  const button = modeButtons.get(mode)!;
  const right = mode === question.from;
  if (!right) {
    questionErrors++;
    flash(button, 'bad');
    modeButtons.get(question.from)!.classList.add('found');
  } else {
    flash(button, 'good');
  }
  finish(right
    ? `Oui, ${keyName(question.key, question.from)}.`
    : `Non, cette mélodie est en ${keyName(question.key, question.from)}.`, right);
  playMelody();
}

function renderMelodyStaff(): void {
  if (!question || !melody) return;
  const notes = melody.measures.flat();
  const done = step === 'done';
  const states: NoteState[] = notes.map((note, i) => {
    if (!done) return 'pending';
    if (i === notes.length - 1) return 'correct'; // la tonique finale
    return note.accidental ? 'corrected' : 'pending'; // la sensible haussée
  });
  renderStaff(melodyStaffEl, clefEl.value as Clef, question.key, melody.measures, states);
}

function renderMelodyExplanation(): void {
  if (!question || !melody) return;
  const notes = melody.measures.flat();
  const last = notes[notes.length - 1];
  const first = notes[0];
  const minor = question.from === 'minor';
  const raised = notes.find((n) => n.accidental);
  const clues = el('ul', 'clues');
  const clue = (text: string) => clues.append(el('li', '', text));
  clue(`Dernière note (en vert) : ${noteName(last)}, la tonique de ${keyName(question.key, question.from)}. Une mélodie finit le plus souvent sur sa tonique.`);
  if (first.letter === last.letter && first.alteration === last.alteration) clue(`Première note : ${noteName(first)}, elle aussi la tonique.`);
  if (minor && raised) {
    clue(`Le ${noteName(raised)}${raised.accidental === 'natural' ? ' (avec un bécarre)' : ''} (en orange) porte un signe accidentel : c'est la sensible de ${keyName(question.key, 'minor')}, haussée d'un demi-ton pour mener à la tonique. En ${keyName(question.key, 'major')}, ${SOLFEGE[raised.letter]} reste ${alterationText(keyAlteration(question.key, raised.letter))}.`);
  } else if (minor) {
    clue("Ici, la sensible n'apparaît pas : c'est la note finale qui décide.");
  } else {
    clue(`Aucun signe accidentel : pas de sensible haussée, ce qui va avec ${keyName(question.key, 'major')}.`);
  }
  explanationEl.replaceChildren(el('h3', '', 'Les indices'), clues);
}

function alterationText(alteration: Alteration): string {
  return alteration === 0 ? 'naturel' : `${alterationWord(alteration)} (armure)`;
}

function playMelody(): void {
  melody?.measures.flat().forEach((note, i) => playMidi(note.midi, BEAT * 0.9, i * BEAT));
}

// ——— Événements ———

function next(): void {
  if (step !== 'done' || position >= SERIES_LENGTH - 1) return;
  position++;
  newQuestion(true);
}

for (const select of [modeEl, maxEl, directionEl, clefEl]) select.addEventListener('change', newSeries);
newSeriesEl.addEventListener('click', newSeries);
nextEl.addEventListener('click', next);
listenEl.addEventListener('click', playMelody);

await loadStaffFonts();
newSeries();
