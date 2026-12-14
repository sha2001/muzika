import './style.css';
import { playMidi } from './audio';
import { createKeyboard } from './keyboard';
import { ROMAN, generateDictation, scaleDegree, stepLabel, stepWords, type Dictation, type DictationOptions, type Mode, type Motion } from './melody';
import { KEY_NAMES, noteName, type Clef, type ResolvedNote } from './music';
import { scaleNoteName, tonicFor } from './scales';
import { loadStaffFonts, renderStaff, type NoteState } from './staff';

const SERIES_LENGTH = 5;
const BEAT = 0.6; // secondes par noire

const KEY_SETS: Record<string, DictationOptions['keys']> = {
  c: [{ key: 0, mode: 'major' }],
  major2: [-2, -1, 0, 1, 2].map((key) => ({ key, mode: 'major' })),
  all2: [-2, -1, 0, 1, 2].flatMap((key) => [{ key, mode: 'major' as Mode }, { key, mode: 'minor' as Mode }]),
  all3: [-3, -2, -1, 0, 1, 2, 3].flatMap((key) => [{ key, mode: 'major' as Mode }, { key, mode: 'minor' as Mode }]),
};

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const staffEl = $<HTMLDivElement>('staff');
const keyInfoEl = $<HTMLParagraphElement>('key-info');
const messageEl = $<HTMLParagraphElement>('message');
const progressEl = $<HTMLParagraphElement>('progress');
const keyboardEl = $<HTMLDivElement>('keyboard');
const explanationEl = $<HTMLElement>('explanation');
const nextEl = $<HTMLButtonElement>('next');
const playKeyEl = $<HTMLButtonElement>('play-key');
const playMelodyEl = $<HTMLButtonElement>('play-melody');
const playStepEl = $<HTMLButtonElement>('play-step');
const clefEl = $<HTMLSelectElement>('clef');
const keysEl = $<HTMLSelectElement>('keys');
const motionEl = $<HTMLSelectElement>('motion');
const measuresEl = $<HTMLSelectElement>('measures');
const labelsEl = $<HTMLInputElement>('labels');
const newSeriesEl = $<HTMLButtonElement>('new-series');

let dictation: Dictation | null = null;
let notes: ResolvedNote[] = [];
let current = 1; // la première note est donnée
let errors: number[] = [];
let position = 0;
let perfect = 0; // dictées sans erreur
let totalErrors = 0;

const keyboard = createKeyboard(keyboardEl, onPress);

function say(text: string, kind: 'good' | 'bad' | 'info' = 'info'): void {
  messageEl.textContent = text;
  messageEl.dataset.kind = kind;
}

function keyName(d: Pick<Dictation, 'key' | 'mode'>): string {
  const tonic = tonicFor(d.key, d.mode === 'major' ? 'major' : 'harmonic-minor');
  return `${scaleNoteName(tonic)} ${d.mode === 'major' ? 'majeur' : 'mineur'}`;
}

function signatureText(key: number): string {
  if (key === 0) return 'sans altération';
  return `${Math.abs(key)} ${key > 0 ? '♯' : '♭'}`;
}

const done = () => current >= notes.length;

function newSeries(): void {
  position = 0;
  perfect = 0;
  totalErrors = 0;
  newSeriesEl.classList.remove('pulse');
  newDictation(false);
}

function newDictation(play: boolean): void {
  dictation = generateDictation({
    clef: clefEl.value as Clef,
    keys: KEY_SETS[keysEl.value],
    motion: motionEl.value as Motion,
    measures: Number(measuresEl.value),
  });
  notes = dictation.measures.flat();
  current = 1;
  errors = notes.map(() => 0);
  say(`La première note, ${noteName(notes[0])}, est donnée. Écoute la tonalité et la mélodie, puis trouve la note suivante.`);
  render();
  if (play) playIntro();
}

function render(): void {
  if (!dictation) return;
  const states: NoteState[] = notes.map((_, i) => {
    if (i === 0) return 'pending';
    if (i < current) return errors[i] === 0 ? 'correct' : 'corrected';
    return i === current ? 'current' : 'pending';
  });
  const hidden = notes.map((_, i) => i >= current);
  renderStaff(staffEl, clefEl.value as Clef, dictation.key, dictation.measures, states, hidden);
  keyInfoEl.textContent = `Tonalité : ${keyName(dictation)} · armure : ${signatureText(dictation.key)}`;
  progressEl.textContent = `Dictée ${position + 1} / ${SERIES_LENGTH} · note ${Math.min(current + 1, notes.length)} / ${notes.length} · erreurs : ${totalErrors}`;
  playStepEl.disabled = done();
  explanationEl.hidden = !done();
  if (done()) renderExplanation();
  nextEl.hidden = !done() || position >= SERIES_LENGTH - 1;
}

function onPress(pitchClass: number): void {
  if (!dictation || done()) {
    playMidi(60 + pitchClass);
    return;
  }
  const note = notes[current];
  if (pitchClass !== note.pitchClass) {
    errors[current]++;
    totalErrors++;
    playMidi((note.octave + 1) * 12 + pitchClass);
    keyboard.flash(pitchClass, 'bad');
    say(`Non, ce n'est pas ${KEY_NAMES[pitchClass]}. ${hint()}`, 'bad');
    render();
    return;
  }

  playMidi(note.midi);
  keyboard.flash(pitchClass, 'good');
  current++;
  if (!done()) {
    say(`Oui, ${noteName(note)}${foundDetail(note)} Note suivante ?`, 'good');
  } else {
    finish();
  }
  render();
}

/** Précision sur l'altération trouvée : armure ou sensible haussée. */
function foundDetail(note: ResolvedNote): string {
  if (!dictation) return '.';
  if (note.accidental && dictation.mode === 'minor') return ' : en mineur, la sensible est haussée.';
  if (note.source === 'key') return ` : l'altération vient de l'armure.`;
  if (note.source === 'measure') return ' : la sensible reste haussée jusqu’à la fin de la mesure.';
  return '.';
}

function hint(): string {
  if (!dictation) return '';
  const tries = errors[current];
  const from = dictation.degrees[current - 1];
  const to = dictation.degrees[current];
  if (tries === 1) return 'Réécoute le passage : la note monte-t-elle ou descend-elle ?';
  if (tries === 2) return `Indice : depuis ${noteName(notes[current - 1])}, la note ${stepWords(from, to)}.`;
  return `Indice : la note ${stepWords(from, to)} ; c'est le degré ${ROMAN[scaleDegree(to)]} de la gamme.`;
}

function finish(): void {
  const dictationErrors = errors.reduce((a, b) => a + b, 0);
  if (dictationErrors === 0) perfect++;
  const last = position >= SERIES_LENGTH - 1;
  say((dictationErrors === 0 ? 'Bravo, dictée sans faute !' : `Dictée terminée, avec ${dictationErrors} erreur${dictationErrors > 1 ? 's' : ''}.`)
    + (last ? ` Série terminée : ${perfect} / ${SERIES_LENGTH} dictées sans faute.` : ''), 'good');
  if (last) newSeriesEl.classList.add('pulse');
  setTimeout(() => playMelody(), 700);
  setTimeout(() => (last ? newSeriesEl : nextEl).focus());
}

/** Récapitulatif : notes, degrés et mouvements de la mélodie. */
function renderExplanation(): void {
  if (!dictation) return;
  const { degrees } = dictation;
  const ladder = document.createElement('div');
  ladder.className = 'ladder melody-ladder';
  notes.forEach((note, i) => {
    if (i > 0) {
      const gap = document.createElement('span');
      gap.className = 'gap';
      gap.textContent = stepLabel(degrees[i - 1], degrees[i]);
      ladder.append(gap);
    }
    const chip = document.createElement('span');
    chip.className = errors[i] > 0 ? 'degree missed' : 'degree';
    chip.innerHTML = `${noteName(note)}<small>${ROMAN[scaleDegree(degrees[i])]}</small>`;
    ladder.append(chip);
  });

  const leaps = degrees.slice(1).filter((d, i) => Math.abs(d - degrees[i]) >= 2).length;
  const title = document.createElement('h3');
  title.textContent = 'La mélodie';
  const intro = document.createElement('p');
  intro.textContent = `En ${keyName(dictation)}, la mélodie part du degré ${ROMAN[scaleDegree(degrees[0])]} et finit sur la tonique (I). `
    + (leaps ? `Elle avance surtout par notes voisines, avec ${leaps} saut${leaps > 1 ? 's' : ''}.` : 'Elle avance uniquement par notes voisines.');
  const tip = document.createElement('p');
  tip.textContent = errors.some((e) => e > 0)
    ? 'Les notes en orange ont demandé plusieurs essais : réécoute la mélodie en suivant la portée, et repère le mouvement à ces endroits.'
    : 'Réécoute la mélodie en suivant la portée et en chantant le nom des notes.';
  explanationEl.replaceChildren(title, intro, ladder, tip);
}

// ——— Écoute ———

function tonicMidi(): number {
  return notes[notes.length - 1].midi; // la mélodie finit sur la tonique
}

/** L'accord de la tonique, arpégé puis plaqué. Renvoie sa durée. */
function playKey(): number {
  if (!dictation) return 0;
  const root = tonicMidi();
  const chord = [root, root + (dictation.mode === 'major' ? 4 : 3), root + 7];
  chord.forEach((midi, i) => playMidi(midi, 0.5, i * 0.3));
  chord.forEach((midi) => playMidi(midi, 1.2, 1));
  return 2.4;
}

function playMelody(delay = 0): void {
  notes.forEach((note, i) => playMidi(note.midi, BEAT * 0.9, delay + i * BEAT));
}

function playIntro(): void {
  playMelody(playKey());
}

function playStep(): void {
  if (done()) return;
  playMidi(notes[current - 1].midi, BEAT * 0.9);
  playMidi(notes[current].midi, BEAT * 1.5, BEAT);
}

function next(): void {
  if (!done() || position >= SERIES_LENGTH - 1) return;
  position++;
  newDictation(true);
}

for (const el of [clefEl, keysEl, motionEl, measuresEl]) el.addEventListener('change', newSeries);
labelsEl.addEventListener('change', () => keyboardEl.classList.toggle('show-labels', labelsEl.checked));
newSeriesEl.addEventListener('click', () => { newSeries(); playIntro(); });
nextEl.addEventListener('click', next);
playKeyEl.addEventListener('click', () => { playKey(); });
playMelodyEl.addEventListener('click', () => playMelody());
playStepEl.addEventListener('click', playStep);

await loadStaffFonts();
newSeries();
