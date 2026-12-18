import './style.css';
import { playMidi } from './audio';
import { createKeyboard } from './keyboard';
import {
  DEFAULT_OPTIONS, KEY_NAMES, KEY_SIGNATURES, SOLFEGE, alterationWord, generateExercise, keySignatureLabel, noteName,
  type Clef, type ExerciseOptions, type ResolvedNote,
} from './music';
import { loadStaffFonts, renderStaff, type NoteState } from './staff';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const staffEl = $<HTMLDivElement>('staff');
const messageEl = $<HTMLParagraphElement>('message');
const progressEl = $<HTMLParagraphElement>('progress');
const answerZoneEl = $<HTMLDivElement>('answer-zone');
const keyboardEl = $<HTMLDivElement>('keyboard');
const clefEl = $<HTMLSelectElement>('clef');
const keySignatureEl = $<HTMLSelectElement>('key-signature');
const keyInfoEl = $<HTMLParagraphElement>('key-info');
const measuresEl = $<HTMLSelectElement>('measures');
const accidentalsEl = $<HTMLInputElement>('accidentals');
const labelsEl = $<HTMLInputElement>('labels');
const newSeriesEl = $<HTMLButtonElement>('new-series');

let options: ExerciseOptions = { ...DEFAULT_OPTIONS };
let measures: ResolvedNote[][] = [];
let notes: ResolvedNote[] = [];
let states: NoteState[] = [];
let errors: number[] = [];
let current = 0;

const keyboard = createKeyboard(keyboardEl, onPress);

keySignatureEl.append(
  ...KEY_SIGNATURES.map((key) => new Option(keySignatureLabel(key), String(key))),
  new Option('Aléatoire', 'random'),
);

function chosenKeySignature(): number {
  if (keySignatureEl.value !== 'random') return Number(keySignatureEl.value);
  // Une armure différente de la précédente, pour que le changement se voie.
  const others = KEY_SIGNATURES.filter((key) => key !== options.keySignature);
  return others[Math.floor(Math.random() * others.length)];
}

function newSeries(): void {
  options = {
    ...options,
    clef: clefEl.value as Clef,
    keySignature: chosenKeySignature(),
    accidentals: accidentalsEl.checked,
    measures: Number(measuresEl.value),
  };
  keyInfoEl.textContent = `Armure : ${keySignatureLabel(options.keySignature)}`;
  measures = generateExercise(options);
  notes = measures.flat();
  states = notes.map((_, i) => (i === 0 ? 'current' : 'pending'));
  errors = notes.map(() => 0);
  current = 0;
  newSeriesEl.classList.remove('pulse');
  say('Quelle est la note en bleu ?');
  render();
}

function render(): void {
  renderStaff(staffEl, options.clef, options.keySignature, measures, states);
  keepCurrentNoteVisible();
  const mistakes = errors.reduce((a, b) => a + b, 0);
  progressEl.textContent = current < notes.length
    ? `Note ${current + 1} / ${notes.length} · erreurs : ${mistakes}`
    : `Erreurs : ${mistakes}`;
}

/** Fait défiler la page pour que la note en cours ne soit pas cachée par le clavier. */
function keepCurrentNoteVisible(): void {
  const target = staffEl.querySelector('.current-note');
  if (!target) return;
  const note = target.getBoundingClientRect();
  const visibleBottom = answerZoneEl.getBoundingClientRect().top;
  if (note.bottom > visibleBottom - 8) window.scrollBy({ top: note.bottom - visibleBottom + 24, behavior: 'smooth' });
  else if (note.top < 8) window.scrollBy({ top: note.top - 24, behavior: 'smooth' });
}

function say(text: string, kind: 'good' | 'bad' | 'info' = 'info'): void {
  messageEl.textContent = text;
  messageEl.dataset.kind = kind;
}

function onPress(pitchClass: number): void {
  if (current >= notes.length) {
    playMidi(60 + pitchClass);
    return;
  }
  const note = notes[current];

  if (pitchClass !== note.pitchClass) {
    errors[current]++;
    playMidi((note.octave + 1) * 12 + pitchClass);
    keyboard.flash(pitchClass, 'bad');
    say(`Non, ce n'est pas ${KEY_NAMES[pitchClass]}. ${hint(note, errors[current])}`.trim(), 'bad');
    render();
    return;
  }

  playMidi(note.midi);
  keyboard.flash(pitchClass, 'good');
  states[current] = errors[current] === 0 ? 'correct' : 'corrected';
  current++;

  if (current < notes.length) {
    states[current] = 'current';
    say(`Bravo, c'était ${noteName(note)}${explanation(note)}`, 'good');
  } else {
    const firstTry = errors.filter((e) => e === 0).length;
    say(`Série terminée : ${firstTry} / ${notes.length} trouvées du premier coup.`, 'good');
    newSeriesEl.classList.add('pulse');
  }
  render();
}

/** Rappelle la règle quand la réponse dépend de l'armure ou d'une altération plus tôt dans la mesure. */
function explanation(note: ResolvedNote): string {
  const word = alterationWord(note.alteration);
  if (note.source === 'key') return ` : le ${word} de l'armure s'applique à tous les ${SOLFEGE[note.letter]}.`;
  if (note.source === 'measure') return ` : le ${word} écrit plus tôt dans la mesure s'applique encore.`;
  if (note.cancels === 'key') return " : le bécarre annule l'altération de l'armure.";
  if (note.cancels === 'measure') return " : le bécarre annule l'altération précédente.";
  return '.';
}

function hint(note: ResolvedNote, attempts: number): string {
  if (attempts < 2) return 'Réessaie !';
  if (note.source === 'key') return "Indice : regarde l'armure, au début de la portée.";
  if (note.source === 'measure') {
    return 'Indice : regarde les altérations écrites plus tôt dans la mesure.';
  }
  return `Indice : compte les lignes et les interlignes depuis une note repère : ${CLEF_REFERENCE[clefEl.value as Clef]}.`;
}

/** La note que chaque clé fixe sur sa ligne : un repère pour lire les autres. */
const CLEF_REFERENCE: Record<Clef, string> = {
  treble: 'en clé de sol, la 2e ligne est Sol',
  bass: 'en clé de fa, la 4e ligne est Fa',
  soprano: 'en clé d’ut 1re ligne, la 1re ligne est Do (le Do du milieu du piano)',
  alto: 'en clé d’ut 3e ligne, la 3e ligne est Do (le Do du milieu du piano)',
  tenor: 'en clé d’ut 4e ligne, la 4e ligne est Do (le Do du milieu du piano)',
};

clefEl.addEventListener('change', newSeries);
keySignatureEl.addEventListener('change', newSeries);
measuresEl.addEventListener('change', newSeries);
accidentalsEl.addEventListener('change', newSeries);
newSeriesEl.addEventListener('click', newSeries);
labelsEl.addEventListener('change', () => keyboardEl.classList.toggle('show-labels', labelsEl.checked));

await loadStaffFonts();
newSeries();
