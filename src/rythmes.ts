import './style.css';
import { audioTime, outputLatency, playClick } from './audio';
import {
  TIME_SIGNATURES, UNITS_PER_BEAT, beatsIn, countLabels, durationText, evaluateTaps, figureFor, figuresFor,
  generateMeasure, onsets,
  type Figure, type RhythmEvent, type RhythmLevel, type TapResult, type TimeSignature,
} from './rhythms';
import { loadStaffFonts, renderRhythmStaff, type NoteState, type RhythmStaffEvent } from './staff';

const SERIES_LENGTH = 10;

/** Glyphes SMuFL de la police Bravura (déjà chargée pour les portées). */
const NOTE_GLYPHS: Record<number, string> = { 16: '', 8: '', 4: '', 2: '', 1: '' };
const REST_GLYPHS: Record<number, string> = { 16: '', 8: '', 4: '', 2: '', 1: '' };
const DOT = '';

function glyph(figure: Figure): string {
  const glyphs = figure.rest ? REST_GLYPHS : NOTE_GLYPHS;
  if (glyphs[figure.units]) return glyphs[figure.units];
  return `${glyphs[(figure.units * 2) / 3]} ${DOT}`; // figure pointée : 1,5 fois la figure de base
}

const article = (name: string) => (/soupir/.test(name) ? 'un' : 'une');

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const staffEl = $<HTMLDivElement>('rhythm-staff');
const messageEl = $<HTMLParagraphElement>('message');
const progressEl = $<HTMLParagraphElement>('progress');
const figuresEl = $<HTMLDivElement>('figures');
const explanationEl = $<HTMLElement>('explanation');
const nextEl = $<HTMLButtonElement>('next');
const listenEl = $<HTMLButtonElement>('listen');
const startEl = $<HTMLButtonElement>('start');
const padEl = $<HTMLButtonElement>('tap-pad');
const modeEl = $<HTMLSelectElement>('mode');
const timeSignatureEl = $<HTMLSelectElement>('time-signature');
const levelEl = $<HTMLSelectElement>('level');
const tempoEl = $<HTMLSelectElement>('tempo');
const countingEl = $<HTMLInputElement>('counting');
const newSeriesEl = $<HTMLButtonElement>('new-series');

type Mode = 'complete' | 'tap';
type TapPhase = 'idle' | 'count-in' | 'playing' | 'result';

let mode: Mode = 'complete';
let timeSignature: TimeSignature = '4/4';
let level: RhythmLevel = 1;
let measures: RhythmEvent[][] = [];
let position = 0;
let successes = 0;
let totalErrors = 0;

// Compléter la mesure
let hidden = 0; // index de la figure à trouver dans la mesure
let errors = 0;
let solved = false;

// Taper le rythme
let phase: TapPhase = 'idle';
let taps: number[] = [];
let tapResults: TapResult[] = [];
let session = 0; // invalide les minuteries d'un essai abandonné

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function say(text: string, kind: 'good' | 'bad' | 'info' = 'info'): void {
  messageEl.textContent = text;
  messageEl.dataset.kind = kind;
}

function flash(button: HTMLButtonElement, kind: 'good' | 'bad'): void {
  button.classList.remove('good', 'bad');
  void button.offsetWidth; // relance l'animation
  button.classList.add(kind);
}

function chooseTimeSignature(): TimeSignature {
  const value = timeSignatureEl.value;
  if (value !== 'mixed') return value as TimeSignature;
  return TIME_SIGNATURES[Math.floor(Math.random() * TIME_SIGNATURES.length)];
}

function newSeries(): void {
  session++;
  mode = modeEl.value as Mode;
  level = Number(levelEl.value) as RhythmLevel;
  document.body.dataset.mode = mode;
  position = 0;
  successes = 0;
  totalErrors = 0;
  newSeriesEl.classList.remove('pulse');
  newExercise();
}

function newExercise(): void {
  session++;
  timeSignature = chooseTimeSignature();
  if (mode === 'complete') {
    measures = [generateMeasure(timeSignature, level)];
    hidden = Math.floor(Math.random() * measures[0].length);
    errors = 0;
    solved = false;
    buildFigureButtons();
    say(measures[0][hidden].rest ? 'Quel silence manque dans la mesure ?' : 'Quelle note manque dans la mesure ?');
  } else {
    measures = [generateMeasure(timeSignature, level), generateMeasure(timeSignature, level)];
    phase = 'idle';
    taps = [];
    tapResults = [];
    say('Écoute le rythme si tu veux, puis appuie sur Démarrer : une mesure de décompte, puis tape chaque note.');
  }
  render();
}

// ——— Rendu ———

function render(): void {
  const events = measures.flat();
  const labels = measures.flatMap(countLabels);
  let index = 0;
  const staffMeasures = measures.map((measure) => measure.map((event): RhythmStaffEvent => {
    const i = index++;
    if (mode === 'complete') {
      const isHidden = i === hidden && !solved;
      return {
        ...event,
        hidden: isHidden,
        state: solved && i === hidden ? (errors === 0 ? 'correct' : 'corrected') : 'pending',
        label: solved ? labels[i] : undefined,
      };
    }
    return { ...event, state: tapState(i, events), label: countingEl.checked ? labels[i] : undefined };
  }));
  renderRhythmStaff(staffEl, timeSignature, staffMeasures);

  const done = mode === 'complete' ? solved : phase === 'result';
  explanationEl.hidden = !done;
  if (done) {
    if (mode === 'complete') renderCompleteExplanation();
    else renderTapExplanation();
  }
  const last = mode === 'complete' && position >= SERIES_LENGTH - 1;
  nextEl.hidden = !done || last;
  nextEl.textContent = mode === 'complete' ? 'Mesure suivante' : 'Rythme suivant';

  for (const button of figuresEl.querySelectorAll('button')) button.disabled = solved;
  startEl.disabled = phase === 'count-in' || phase === 'playing';
  listenEl.disabled = startEl.disabled;
  startEl.textContent = phase === 'result' ? 'Réessayer' : 'Démarrer';
  padEl.disabled = !(phase === 'count-in' || phase === 'playing');

  progressEl.textContent = mode === 'complete'
    ? `Mesure ${position + 1} / ${SERIES_LENGTH} · erreurs : ${totalErrors}`
    : `Rythme ${position + 1} · réussis : ${successes} / ${position + (phase === 'result' ? 1 : 0)}`;
}

function tapState(index: number, events: RhythmEvent[]): NoteState {
  if (phase !== 'result' || events[index].rest) return 'pending';
  const noteIndex = events.slice(0, index).filter((e) => !e.rest).length;
  return ({ ok: 'correct', early: 'corrected', late: 'corrected', missed: 'wrong' } as const)[tapResults[noteIndex]];
}

// ——— Compléter la mesure ———

function buildFigureButtons(): void {
  const answer = measures[0][hidden];
  figuresEl.replaceChildren(...figuresFor(level, answer.rest).map((figure) => {
    const button = el('button', 'letter figure');
    button.type = 'button';
    button.append(el('span', 'glyph', glyph(figure)), el('span', '', figure.name));
    button.addEventListener('click', () => onFigure(figure, button));
    return button;
  }));
}

function onFigure(figure: Figure, button: HTMLButtonElement): void {
  if (solved) return;
  const answer = measures[0][hidden];
  if (figure.units !== answer.units) {
    errors++;
    totalErrors++;
    flash(button, 'bad');
    const total = beatsIn(timeSignature) * UNITS_PER_BEAT;
    const others = total - answer.units;
    say(errors >= 2
      ? `Non. Indice : la mesure fait ${durationText(total)}, les autres figures font ${durationText(others)}.`
      : `Non, ${article(figure.name)} ${figure.name} dure ${durationText(figure.units)}. Compte les temps déjà présents dans la mesure.`,
    'bad');
    render();
    return;
  }
  solved = true;
  if (errors === 0) successes++;
  flash(button, 'good');
  const last = position >= SERIES_LENGTH - 1;
  say(`Bravo, ${article(figure.name)} ${figure.name} (${durationText(figure.units)}).`
    + (last ? ` Série terminée : ${successes} / ${SERIES_LENGTH} du premier coup.` : ''), 'good');
  if (last) newSeriesEl.classList.add('pulse');
  render();
  playRhythm();
  setTimeout(() => (last ? newSeriesEl : nextEl).focus());
}

function renderCompleteExplanation(): void {
  const measure = measures[0];
  const answer = figureFor(measure[hidden]);
  const total = beatsIn(timeSignature) * UNITS_PER_BEAT;
  const others = total - answer.units;
  // Les figures regroupées par temps (une figure longue couvre plusieurs temps).
  const lines = el('ul', 'beat-groups');
  let group: HTMLElement[] = [];
  let groupStart = 0;
  let at = 0;
  measure.forEach((event, i) => {
    const figure = figureFor(event);
    if (group.length) group.push(el('span', 'plus', '+'));
    group.push(el('span', i === hidden ? 'figure-chip answer' : 'figure-chip', `${figure.name} (${durationText(event.units)})`));
    at += event.units;
    if (at % UNITS_PER_BEAT === 0) {
      const first = groupStart / UNITS_PER_BEAT + 1;
      const last = at / UNITS_PER_BEAT;
      const li = el('li');
      li.append(el('span', 'beat', first === last ? `Temps ${first}` : `Temps ${first} à ${last}`), ...group);
      lines.append(li);
      group = [];
      groupStart = at;
    }
  });
  explanationEl.replaceChildren(
    el('h3', '', 'Comment trouver la figure'),
    el('p', '', `Une mesure à ${timeSignature} contient ${durationText(total)} : le chiffre du haut compte les temps, le 4 du bas dit qu'un temps est une noire.`),
    lines,
    el('p', '', `Les autres figures font ${durationText(others)} ; il manque ${durationText(answer.units)} : ${article(answer.name)} ${answer.name}.`),
    el('p', '', 'Le comptage est maintenant écrit sous chaque figure : chaque nombre tombe sur un temps.'),
  );
}

// ——— Taper le rythme ———

function timing() {
  const beat = 60 / Number(tempoEl.value);
  return { beat, unit: beat / UNITS_PER_BEAT };
}

/** Joue le rythme (clics graves) sur le métronome (clics aigus), sans décompte. */
function playRhythm(): void {
  const { beat, unit } = timing();
  const start = audioTime() + 0.15;
  const beats = beatsIn(timeSignature);
  measures.forEach((measure, m) => {
    const measureStart = start + m * beats * beat;
    for (let b = 0; b < beats; b++) playClick(measureStart + b * beat, b === 0 ? 'accent' : 'beat');
    onsets(measure).forEach((at, i) => {
      if (!measure[i].rest) playClick(measureStart + at * unit, 'note');
    });
  });
}

function startTapping(): void {
  if (phase === 'count-in' || phase === 'playing') return;
  const token = ++session;
  const { beat, unit } = timing();
  const beats = beatsIn(timeSignature);
  const countIn = audioTime() + 0.3;
  const rhythmStart = countIn + beats * beat;
  const end = rhythmStart + measures.length * beats * beat;

  // Décompte d'une mesure, puis métronome pendant le rythme.
  for (let b = 0; b < beats * (measures.length + 1); b++) {
    playClick(countIn + b * beat, b % beats === 0 ? 'accent' : 'beat');
  }

  const expected: number[] = [];
  measures.forEach((measure, m) => {
    onsets(measure).forEach((at, i) => {
      if (!measure[i].rest) expected.push(rhythmStart + (m * beats * UNITS_PER_BEAT + at) * unit);
    });
  });
  // Tolérance : moins de la moitié de la plus petite figure, entre 60 et 120 ms.
  const smallest = Math.min(...measures.flat().map((e) => e.units)) * unit;
  const tolerance = Math.max(0.06, Math.min(0.12, smallest * 0.4));

  taps = [];
  tapResults = [];
  phase = 'count-in';
  say(`Décompte : ${Array.from({ length: beats }, (_, i) => i + 1).join(', ')}…`);
  render();
  padEl.focus();

  const at = (time: number, action: () => void) =>
    setTimeout(() => { if (token === session) action(); }, Math.max(0, (time - audioTime()) * 1000));
  at(rhythmStart - 0.05, () => {
    phase = 'playing';
    say('À toi : tape chaque note !');
    render();
  });
  at(end + 0.3, () => {
    const result = evaluateTaps(expected, taps, tolerance);
    tapResults = result.results;
    phase = 'result';
    const count = (r: TapResult) => tapResults.filter((x) => x === r).length;
    const ok = count('ok');
    const success = count('missed') === 0 && result.extra === 0 && ok >= expected.length - 1;
    if (success) successes++;
    const details = [
      count('early') && `${count('early')} trop tôt`,
      count('late') && `${count('late')} trop tard`,
      count('missed') && `${count('missed')} manquée${count('missed') > 1 ? 's' : ''}`,
      result.extra && `${result.extra} frappe${result.extra > 1 ? 's' : ''} en trop`,
    ].filter(Boolean).join(', ');
    say(`${success ? 'Bravo ! ' : ''}${ok} / ${expected.length} notes à temps${details ? ` (${details})` : ''}.`,
      success ? 'good' : 'bad');
    render();
    setTimeout(() => (success ? nextEl : startEl).focus());
  });
}

function tap(): void {
  if (phase !== 'count-in' && phase !== 'playing') return;
  taps.push(audioTime() - outputLatency());
  playClick(audioTime(), 'note');
  padEl.classList.remove('hit');
  void padEl.offsetWidth;
  padEl.classList.add('hit');
}

function renderTapExplanation(): void {
  explanationEl.replaceChildren(
    el('h3', '', 'Pour progresser'),
    el('p', '', 'En vert, les notes à temps ; en orange, un peu trop tôt ou trop tard ; en rouge, les notes manquées.'),
    el('p', '', 'Compte les temps à voix haute pendant le décompte et continue pendant le rythme ; dis « et » au milieu du temps pour placer les croches. Une note longue ne se tape qu\'une fois : on la tient en continuant à compter.'),
    el('p', '', 'Si c\'est difficile, écoute d\'abord le rythme, ou baisse le tempo.'),
  );
}

// ——— Événements ———

function next(): void {
  if (mode === 'complete' && (!solved || position >= SERIES_LENGTH - 1)) return;
  position++;
  newExercise();
}

modeEl.addEventListener('change', newSeries);
timeSignatureEl.addEventListener('change', newSeries);
levelEl.addEventListener('change', newSeries);
tempoEl.addEventListener('change', () => { session++; phase = 'idle'; render(); });
countingEl.addEventListener('change', render);
newSeriesEl.addEventListener('click', newSeries);
nextEl.addEventListener('click', next);
listenEl.addEventListener('click', playRhythm);
startEl.addEventListener('click', startTapping);
padEl.addEventListener('pointerdown', (event) => { event.preventDefault(); tap(); });
document.addEventListener('keydown', (event) => {
  if (mode !== 'tap' || event.code !== 'Space' || event.repeat) return;
  if (phase === 'count-in' || phase === 'playing') {
    event.preventDefault();
    tap();
  }
});

await loadStaffFonts();
newSeries();
