import './style.css';
import { playMidi } from './audio';
import {
  INTERVAL_NUMBERS, NUMBER_NAMES, QUALITY_NAMES, explainInterval, generateInterval, intervalName, isPerfectNumber,
  qualitiesFor, referenceSemitones, tonesText,
  type IntervalExercise, type IntervalLevel, type IntervalNumber, type Presentation, type Quality,
} from './intervals';
import { SOLFEGE, noteName, type Clef } from './music';
import { loadStaffFonts, renderIntervalStaff } from './staff';

const SERIES_LENGTH = 10;
const PRESENTATIONS: Presentation[] = ['ascending', 'descending', 'harmonic'];

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const staffEl = $<HTMLDivElement>('interval-staff');
const messageEl = $<HTMLParagraphElement>('message');
const progressEl = $<HTMLParagraphElement>('progress');
const numbersEl = $<HTMLDivElement>('numbers');
const qualitiesEl = $<HTMLDivElement>('qualities');
const clefEl = $<HTMLSelectElement>('clef');
const presentationEl = $<HTMLSelectElement>('presentation');
const levelEl = $<HTMLSelectElement>('level');
const newSeriesEl = $<HTMLButtonElement>('new-series');
const listenEl = $<HTMLButtonElement>('listen');
const nextEl = $<HTMLButtonElement>('next');
const explanationEl = $<HTMLElement>('explanation');

let exercise: IntervalExercise;
let level: IntervalLevel = 'quality';
let position = 0; // index de l'intervalle dans la série
let firstTry = 0; // intervalles trouvés sans erreur
let errors = 0; // erreurs sur l'intervalle en cours
let totalErrors = 0;
let numberFound = false;
let done = false;

const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);

function makeButton(parent: HTMLElement, label: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'letter';
  button.textContent = label;
  button.addEventListener('click', onClick);
  parent.append(button);
  return button;
}

const numberButtons = new Map<IntervalNumber, HTMLButtonElement>(
  INTERVAL_NUMBERS.map((n) => [n, makeButton(numbersEl, capitalize(NUMBER_NAMES[n]), () => onNumber(n))]),
);
const qualityButtons = new Map<Quality, HTMLButtonElement>(
  (['dim', 'min', 'maj', 'perfect', 'aug'] as Quality[])
    .map((q) => [q, makeButton(qualitiesEl, capitalize(QUALITY_NAMES[q]), () => onQuality(q))]),
);

function flash(button: HTMLButtonElement, kind: 'good' | 'bad'): void {
  button.classList.remove('good', 'bad');
  void button.offsetWidth; // relance l'animation
  button.classList.add(kind);
}

function say(text: string, kind: 'good' | 'bad' | 'info' = 'info'): void {
  messageEl.textContent = text;
  messageEl.dataset.kind = kind;
}

function newSeries(): void {
  level = levelEl.value as IntervalLevel;
  position = 0;
  firstTry = 0;
  totalErrors = 0;
  newSeriesEl.classList.remove('pulse');
  newInterval();
}

function newInterval(play = false): void {
  const choice = presentationEl.value;
  const presentation = choice === 'mixed'
    ? PRESENTATIONS[Math.floor(Math.random() * PRESENTATIONS.length)]
    : choice as Presentation;
  exercise = generateInterval(clefEl.value as Clef, level, presentation);
  errors = 0;
  numberFound = false;
  done = false;
  for (const button of [...numberButtons.values(), ...qualityButtons.values()]) {
    button.classList.remove('found', 'good', 'bad');
  }
  say(level === 'number' ? 'Quel est le nom de cet intervalle ?' : "Quel est le nom de l'intervalle ?");
  render();
  if (play) listen();
}

function render(): void {
  const state = done ? (errors === 0 ? 'correct' : 'corrected') : 'pending';
  renderIntervalStaff(staffEl, clefEl.value as Clef, exercise.notes, exercise.presentation === 'harmonic', state);

  for (const [n, button] of numberButtons) {
    button.disabled = done || numberFound;
    button.classList.toggle('found', numberFound && n === exercise.interval.number);
  }
  // Les qualités n'apparaissent qu'une fois le nom trouvé, et seulement celles qui existent pour ce nom.
  const asksQuality = level !== 'number' && numberFound;
  qualitiesEl.hidden = !asksQuality;
  const possible = qualitiesFor(exercise.interval.number);
  for (const [q, button] of qualityButtons) {
    button.hidden = !possible.includes(q);
    button.disabled = done;
    button.classList.toggle('found', done && q === exercise.interval.quality);
  }

  nextEl.hidden = !done || position >= SERIES_LENGTH - 1;
  explanationEl.hidden = !done;
  if (done) renderExplanation();
  progressEl.textContent = `Intervalle ${position + 1} / ${SERIES_LENGTH} · erreurs : ${totalErrors}`;
}

/** Crée un élément avec une classe et un texte. */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

/** Explication pas à pas : compter les notes, compter les tons, appliquer les altérations, construire. */
function renderExplanation(): void {
  const e = explainInterval(exercise.notes);
  if (!e) return;
  const { low, high, interval, natural } = e;
  const number = NUMBER_NAMES[interval.number];
  const parts: HTMLElement[] = [el('h3', '', 'Comment trouver cet intervalle')];
  const step = (title: string, ...content: (HTMLElement | string)[]) => {
    const block = el('div', 'explain-step');
    block.append(el('h4', '', title), ...content.map((c) => (typeof c === 'string' ? el('p', '', c) : c)));
    parts.push(block);
  };

  // 1. Le nom : la suite des noms de notes, avec les tons entre elles dès le niveau « qualité ».
  const ladder = el('div', 'ladder');
  e.degrees.forEach((letter, i) => {
    if (i > 0 && level !== 'number') {
      const semis = e.steps[i - 1];
      ladder.append(el('span', semis === 1 ? 'gap half' : 'gap', semis === 1 ? '½ ton' : '1 ton'));
    } else if (i > 0) {
      ladder.append(el('span', 'gap plain', '→'));
    }
    ladder.append(el('span', 'degree', SOLFEGE[letter]));
  });
  step('1. Le nom',
    'On compte les noms de notes, de la plus grave à la plus aiguë, les deux comprises :',
    ladder,
    `${interval.number} notes : c'est une ${number}.`
      + (exercise.presentation === 'descending' ? ' En descendant, on compte de la même façon, depuis la note grave.' : ''));

  if (level !== 'number') {
    const lowNatural = SOLFEGE[low.letter];
    const highNatural = SOLFEGE[high.letter];
    step('2. Les tons',
      `Sans altération, ${lowNatural} – ${highNatural} fait ${tonesText(natural.semitones)} : ${intervalName(natural)}.`
      + (e.adjustments.length === 0 ? ' Il n’y a pas d’altération, c’est donc la réponse.' : ''));

    if (e.adjustments.length > 0) {
      const list = el('ul');
      for (const a of e.adjustments) {
        const sign = a.note.alteration === 1 ? '♯' : '♭';
        const where = a.position === 'low' ? 'grave' : 'aiguë';
        const effect = a.effect === 1 ? 'écarte les notes : +½ ton' : 'rapproche les notes : −½ ton';
        list.append(el('li', '', `Le ${sign} sur ${SOLFEGE[a.note.letter]} (note ${where}) ${effect}.`));
      }
      step('3. Les altérations', list,
        `Total : ${tonesText(interval.semitones)}, c'est une ${intervalName(interval)}.`);
    }

    const ref = referenceSemitones(interval.number);
    step('Repère', ref.minor === null
      ? `Une ${number} juste fait ${tonesText(ref.major)} ; un demi-ton de plus : augmentée, un demi-ton de moins : diminuée.`
      : `Une ${number} majeure fait ${tonesText(ref.major)} et une ${number} mineure ${tonesText(ref.minor)} ; `
        + 'un demi-ton de plus que majeure : augmentée, un demi-ton de moins que mineure : diminuée.');
  }

  const count = `compte ${interval.number} notes à partir de ${SOLFEGE[low.letter]} pour arriver sur ${SOLFEGE[high.letter]}`;
  step('Pour construire cet intervalle', level === 'number'
    ? `Pour construire une ${number} au-dessus de ${noteName(low)} : ${count}.`
    : `Pour construire une ${intervalName(interval)} au-dessus de ${noteName(low)} : ${count}, `
      + `puis ajuste avec une altération si besoin pour obtenir ${tonesText(interval.semitones)}. On obtient ${noteName(high)}.`);

  explanationEl.replaceChildren(...parts);
}

function listen(): void {
  const [a, b] = exercise.notes;
  if (exercise.presentation === 'harmonic') {
    playMidi(a.midi, 1.6);
    playMidi(b.midi, 1.6);
  } else {
    playMidi(a.midi, 1.0);
    playMidi(b.midi, 1.2, 0.7);
  }
}

function mistake(button: HTMLButtonElement, text: string): void {
  errors++;
  totalErrors++;
  flash(button, 'bad');
  say(text, 'bad');
  render();
}

function onNumber(number: IntervalNumber): void {
  if (done || numberFound) return;
  const button = numberButtons.get(number)!;
  if (number !== exercise.interval.number) {
    const hint = errors >= 1
      ? ' Compte toutes les notes de la première à la dernière, les deux comprises.'
      : ' Réessaie !';
    mistake(button, `Non, ce n'est pas une ${NUMBER_NAMES[number]}.${hint}`);
    return;
  }
  numberFound = true;
  flash(button, 'good');
  if (level === 'number') {
    finish();
  } else {
    const kind = isPerfectNumber(number)
      ? 'juste, diminuée ou augmentée'
      : 'majeure, mineure, diminuée ou augmentée';
    say(`Oui, une ${NUMBER_NAMES[number]}. Est-elle ${kind} ?`, 'good');
  }
  render();
}

function onQuality(quality: Quality): void {
  if (done || !numberFound) return;
  const button = qualityButtons.get(quality)!;
  if (quality !== exercise.interval.quality) {
    const hint = errors >= 1 ? ` Compte les tons : ouvre l'aide-mémoire si besoin.` : ' Réessaie !';
    mistake(button, `Non, ce n'est pas une ${NUMBER_NAMES[exercise.interval.number]} ${QUALITY_NAMES[quality]}.${hint}`);
    return;
  }
  flash(button, 'good');
  finish();
  render();
}

function finish(): void {
  done = true;
  if (errors === 0) firstTry++;
  const { interval, notes } = exercise;
  const names = notes.map(noteName).join(' – ');
  const what = level === 'number' ? NUMBER_NAMES[interval.number] : intervalName(interval);
  const detail = level === 'number' ? '' : ` (${tonesText(interval.semitones)})`;
  const last = position >= SERIES_LENGTH - 1;
  say(`Bravo : ${names}, ${what}${detail}.${last ? ` Série terminée : ${firstTry} / ${SERIES_LENGTH} du premier coup.` : ''}`, 'good');
  if (last) newSeriesEl.classList.add('pulse');
  listen();
  // Après le rendu, la touche Entrée passe à l'intervalle suivant.
  setTimeout(() => (last ? newSeriesEl : nextEl).focus());
}

function next(): void {
  if (!done || position >= SERIES_LENGTH - 1) return;
  position++;
  newInterval(true);
}

clefEl.addEventListener('change', newSeries);
presentationEl.addEventListener('change', newSeries);
levelEl.addEventListener('change', newSeries);
newSeriesEl.addEventListener('click', newSeries);
listenEl.addEventListener('click', listen);
nextEl.addEventListener('click', next);

await loadStaffFonts();
newSeries();
