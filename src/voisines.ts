import './style.css';
import { playMidi } from './audio';
import type { Mode } from './melody';
import { SOLFEGE, noteName, type Clef, type KeySignature, type ResolvedNote } from './music';
import {
  RELATIONS, RELATION_NAMES, candidates, changedLetters, generateModulation, generatePair, neighbors, parallel,
  randomTonality, relationBetween, sameTonality, tonalityName,
  type Modulation, type Relation, type Tonality,
} from './neighbors';
import { signatureText } from './relativekeys';
import { loadStaffFonts, renderKeySignatureStaff, renderStaff, type NoteState } from './staff';

const SERIES_LENGTH = 10;
const BEAT = 0.55;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const questionEl = $<HTMLParagraphElement>('question');
const keyStaffA = $<HTMLDivElement>('key-staff-a');
const keyStaffB = $<HTMLDivElement>('key-staff-b');
const captionA = $<HTMLElement>('caption-a');
const captionB = $<HTMLElement>('caption-b');
const melodyStaffEl = $<HTMLDivElement>('melody-staff');
const messageEl = $<HTMLParagraphElement>('message');
const progressEl = $<HTMLParagraphElement>('progress');
const answersEl = $<HTMLDivElement>('answers');
const explanationEl = $<HTMLElement>('explanation');
const nextEl = $<HTMLButtonElement>('next');
const listenEl = $<HTMLButtonElement>('listen');
const exerciseEl = $<HTMLSelectElement>('mode');
const modesEl = $<HTMLSelectElement>('modes');
const maxKeyEl = $<HTMLSelectElement>('max-key');
const clefEl = $<HTMLSelectElement>('clef');
const newSeriesEl = $<HTMLButtonElement>('new-series');

type Exercise = 'find' | 'relation' | 'modulation';

let exercise: Exercise = 'find';
let base: Tonality = { key: 0, mode: 'major' }; // la tonalité de départ
let pairTarget: Tonality | null = null; // « quelle relation ? » : la seconde tonalité
let modulation: Modulation | null = null;
let found: Tonality[] = [];
let done = false;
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

function flash(button: HTMLButtonElement, kind: 'good' | 'bad'): void {
  button.classList.remove('good', 'bad');
  void button.offsetWidth; // relance l'animation
  button.classList.add(kind);
}

function say(text: string, kind: 'good' | 'bad' | 'info' = 'info'): void {
  messageEl.textContent = text;
  messageEl.dataset.kind = kind;
}

const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);
/** « Ré », « Ré et Mi », « Ré, Mi et Si ». */
const listText = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} et ${items[items.length - 1]}`);
const name = tonalityName;
/** « 2 ♯ », « 1 ♭ », « 0 altération ». */
const shortSignature = (key: KeySignature) => (key === 0 ? '0 altération' : `${Math.abs(key)} ${key > 0 ? '♯' : '♭'}`);
const modeWord = (mode: Mode) => (mode === 'major' ? 'majeure' : 'mineure');

/** Écart d'armure, en altérations, dit en mots : « une altération de différence », « la même armure »… */
function gapText(a: Tonality, b: Tonality): string {
  const gap = Math.abs(a.key - b.key);
  if (gap === 0) return 'la même armure';
  return `${gap} altération${gap > 1 ? 's' : ''} d'écart`;
}

/** Comparaison d'armures, ex. « a un ♯ de plus que Do majeur », « a 3 altérations d'écart avec Fa mineur ». */
function signatureMove(from: Tonality, to: Tonality): string {
  const shift = to.key - from.key;
  if (shift === 0) return `a la même armure que ${name(from)}`;
  if (shift === 1) return `a ${from.key >= 0 ? 'un ♯ de plus' : 'un ♭ de moins'} que ${name(from)}`;
  if (shift === -1) return `a ${from.key <= 0 ? 'un ♭ de plus' : 'un ♯ de moins'} que ${name(from)}`;
  return `a ${Math.abs(shift)} altérations d'écart avec ${name(from)}`;
}

// ——— Séries ———

function chosenModes(): Mode[] {
  return modesEl.value === 'major' ? ['major'] : ['major', 'minor'];
}

function newSeries(): void {
  exercise = exerciseEl.value as Exercise;
  document.body.dataset.mode = exercise;
  position = 0;
  successes = 0;
  modulation = null;
  pairTarget = null;
  newSeriesEl.classList.remove('pulse');
  newQuestion();
}

function newQuestion(): void {
  const maxKey = Number(maxKeyEl.value);
  found = [];
  done = false;
  errors = 0;
  questionErrors = 0;
  if (exercise === 'find') {
    base = randomTonality(maxKey, chosenModes(), base);
    questionEl.textContent = `Quelles sont les cinq tonalités voisines de ${name(base)} ?`;
    say('Clique les cinq voisines, dans l’ordre que tu veux.');
    buildAnswers(candidates(base).map((t) => ({ label: name(t), onClick: (b) => onFind(t, b) })));
  } else if (exercise === 'relation') {
    const pair = generatePair(maxKey, chosenModes(), pairTarget ? { from: base, to: pairTarget } : null);
    base = pair.from;
    pairTarget = pair.to;
    questionEl.textContent = `Pour ${name(base)}, ${name(pairTarget)} est…`;
    say('Compare les deux armures et les deux modes.');
    buildAnswers([
      ...RELATIONS.map((relation) => ({ label: capitalize(RELATION_NAMES[relation]), onClick: (b: HTMLButtonElement) => onRelation(relation, b) })),
      { label: 'Pas voisine', onClick: (b: HTMLButtonElement) => onRelation(null, b) },
    ]);
  } else {
    modulation = generateModulation(clefEl.value as Clef, maxKey, chosenModes(), modulation);
    base = modulation.from;
    questionEl.textContent = `Cette mélodie commence en ${name(base)}. Vers quelle tonalité voisine module-t-elle ?`;
    say('Écoute la mélodie et cherche les altérations qui ne sont pas dans l’armure.');
    buildAnswers(neighbors(base).map(({ tonality }) => ({ label: name(tonality), onClick: (b) => onModulation(tonality, b) })));
  }
  render();
}

const answerButtons: HTMLButtonElement[] = [];

function buildAnswers(items: { label: string; onClick: (button: HTMLButtonElement) => void }[]): void {
  answersEl.replaceChildren();
  answerButtons.length = 0;
  for (const item of items) {
    const button = el('button', 'letter', item.label);
    button.type = 'button';
    button.addEventListener('click', () => item.onClick(button));
    answersEl.append(button);
    answerButtons.push(button);
  }
}

function render(): void {
  if (exercise !== 'modulation') {
    renderKeySignatureStaff(keyStaffA, 'treble', base.key, []);
    captionA.textContent = `${name(base)} · ${shortSignature(base.key)}`;
    if (exercise === 'relation' && pairTarget) {
      renderKeySignatureStaff(keyStaffB, 'treble', pairTarget.key, []);
      captionB.textContent = `${name(pairTarget)} · ${shortSignature(pairTarget.key)}`;
    }
  } else if (modulation) {
    const notes = modulation.measures.flat();
    const states: NoteState[] = notes.map((note, i) => {
      if (!done || i < 4) return 'pending';
      if (i === notes.length - 1) return 'correct';
      return note.source === 'written' ? 'corrected' : 'pending';
    });
    renderStaff(melodyStaffEl, clefEl.value as Clef, base.key, modulation.measures, states);
  }
  for (const button of answerButtons) button.disabled = done;
  explanationEl.hidden = !done;
  if (done) renderExplanation();
  nextEl.hidden = !done || position >= SERIES_LENGTH - 1;
  const extra = exercise === 'find' ? ` · voisines trouvées : ${found.length} / 5` : '';
  progressEl.textContent = `Question ${position + 1} / ${SERIES_LENGTH}${extra} · réussies du premier coup : ${successes}`;
}

function mistake(button: HTMLButtonElement, text: string): void {
  errors++;
  questionErrors++;
  flash(button, 'bad');
  say(text, 'bad');
  render();
}

function finish(text: string): void {
  done = true;
  if (questionErrors === 0) successes++;
  const last = position >= SERIES_LENGTH - 1;
  say(text + (last ? ` Série terminée : ${successes} / ${SERIES_LENGTH} du premier coup.` : ''), 'good');
  if (last) newSeriesEl.classList.add('pulse');
  render();
  setTimeout(() => (last ? newSeriesEl : nextEl).focus());
}

// ——— Trouver les voisines ———

function onFind(t: Tonality, button: HTMLButtonElement): void {
  if (done || found.some((f) => sameTonality(f, t))) return;
  const relation = relationBetween(base, t);
  if (!relation) {
    const p = parallel(base);
    mistake(button, p && sameTonality(p, t)
      ? `Non : ${name(t)} a la même tonique que ${name(base)}, mais ${gapText(base, t)} (${shortSignature(t.key)} contre ${shortSignature(base.key)}). L'homonyme n'est pas voisine.`
      : `Non : ${name(t)} a ${shortSignature(t.key)}, soit ${gapText(base, t)} avec ${name(base)} (${shortSignature(base.key)}). Les voisines ont au plus une altération de différence.`);
    return;
  }
  found.push(t);
  button.classList.add('found');
  flash(button, 'good');
  if (found.length === 5) {
    finish(`Bravo, les cinq voisines de ${name(base)} sont trouvées.`);
    return;
  }
  say(`Oui : ${name(t)}, ${RELATION_NAMES[relation]} (${shortSignature(t.key)}).`, 'good');
  render();
}

// ——— Quelle relation ? ———

function onRelation(answer: Relation | null, button: HTMLButtonElement): void {
  if (done || !pairTarget) return;
  const relation = relationBetween(base, pairTarget);
  if (answer !== relation) {
    const sameMode = base.mode === pairTarget.mode;
    mistake(button, errors >= 1
      ? `Non. Indice : ${name(pairTarget)} ${signatureMove(base, pairTarget)}, et elle est ${modeWord(pairTarget.mode)}${sameMode ? ' elle aussi' : ` (l'autre mode)`}.`
      : `Non. Compare les armures (${shortSignature(base.key)} et ${shortSignature(pairTarget.key)}) et les modes (${modeWord(base.mode)}, ${modeWord(pairTarget.mode)}).`);
    return;
  }
  flash(button, 'good');
  finish(relation
    ? `Oui : ${name(pairTarget)} est la ${RELATION_NAMES[relation]} de ${name(base)}.`
    : `Oui : ${name(pairTarget)} n'est pas voisine de ${name(base)} (${gapText(base, pairTarget)}).`);
}

// ——— Modulation ———

/** Les signes écrits dans la partie qui module (mesures 2 et 3), sans doublon. */
function newSigns(): string[] {
  if (!modulation) return [];
  const notes = modulation.measures.slice(1).flat().filter((n) => n.source === 'written');
  return [...new Set(notes.map((n) => (n.accidental === 'natural' ? `${SOLFEGE[n.letter]}♮` : noteName(n))))];
}

function onModulation(answer: Tonality, button: HTMLButtonElement): void {
  if (done || !modulation) return;
  if (!sameTonality(answer, modulation.to)) {
    const signs = newSigns();
    const last = modulation.measures[2][3];
    mistake(button, errors >= 1
      ? `Non. Indice : ${signs.length ? `après la 1re mesure ${signs.length > 1 ? 'apparaissent' : 'apparaît'} ${signs.join(', ')}` : 'aucune altération nouvelle n’apparaît après la 1re mesure'} ; la mélodie finit sur ${noteName(last)}.`
      : 'Non. À partir de la 2e mesure, cherche les altérations qui ne sont pas dans l’armure, puis regarde la dernière note.');
    return;
  }
  flash(button, 'good');
  finish(`Oui : la mélodie module vers ${name(modulation.to)}, ${RELATION_NAMES[modulation.relation]} de ${name(base)}.`);
  playMelody();
}

// ——— Explication ———

/** Les six tonalités : départ et voisines, rangées par armure (k−1, k, k+1) et par mode. */
function neighborMap(t: Tonality, highlight: Tonality | null): HTMLTableElement {
  const table = el('table', 'neighbor-map');
  const rows: Mode[] = [t.mode, t.mode === 'major' ? 'minor' : 'major'];
  const body = el('tbody');
  for (const mode of rows) {
    const row = el('tr');
    for (const shift of [-1, 0, 1]) {
      const cell: Tonality = { key: t.key + shift, mode };
      const td = el('td');
      if (Math.abs(cell.key) > 7) {
        row.append(td);
        continue;
      }
      const relation = relationBetween(t, cell);
      const isBase = sameTonality(cell, t);
      if (isBase) td.className = 'base';
      else if (highlight && sameTonality(cell, highlight)) td.className = 'target';
      td.append(
        el('strong', '', name(cell)),
        el('span', '', `${shortSignature(cell.key)} · ${isBase ? 'départ' : relation ? RELATION_NAMES[relation] : ''}`),
      );
      row.append(td);
    }
    body.append(row);
  }
  table.append(body);
  return table;
}

function renderExplanation(): void {
  const parts: HTMLElement[] = [];
  if (exercise === 'find') {
    const p = parallel(base);
    parts.push(
      el('h3', '', `Les voisines de ${name(base)}`),
      neighborMap(base, null),
      el('p', '', `Sur la même ligne, la tonalité de la sous-dominante (à gauche) et de la dominante (à droite) ; dessous, les relatives. Toutes ont ${shortSignature(base.key)}, ou une altération de plus ou de moins.`
        + (p ? ` ${name(p)}, l'homonyme, a ${shortSignature(p.key)} : elle n'est pas voisine.` : '')),
    );
  } else if (exercise === 'relation' && pairTarget) {
    const relation = relationBetween(base, pairTarget);
    parts.push(
      el('h3', '', `${name(base)} → ${name(pairTarget)}`),
      el('p', '', relation
        ? `${name(pairTarget)} ${signatureMove(base, pairTarget)} et elle est ${modeWord(pairTarget.mode)}${base.mode === pairTarget.mode ? ' elle aussi' : ` (l'autre mode)`} : c'est la ${RELATION_NAMES[relation]}.`
        : `${name(pairTarget)} a ${shortSignature(pairTarget.key)} contre ${shortSignature(base.key)} pour ${name(base)} : ${gapText(base, pairTarget)}, ce n'est pas une voisine.`
          + (sameTonality(parallel(base) ?? base, pairTarget) ? ' Même tonique, autre mode : c\'est l\'homonyme.' : '')),
      neighborMap(base, relation ? pairTarget : null),
    );
  } else if (modulation) {
    const { from, to, relation } = modulation;
    const changed = changedLetters(from, to);
    const signs = newSigns();
    const tonic = modulation.measures[2][3];
    parts.push(
      el('h3', '', `${name(from)} → ${name(to)}`),
      el('p', '', `C'est la ${RELATION_NAMES[relation]}. ${changed.length === 1 ? 'Une seule note change' : `${changed.length} notes changent`} entre les deux gammes : ${listText(changed.map((letter) => SOLFEGE[letter]))}.`
        + (signs.length ? ` Après la 1re mesure, ${signs.length > 1 ? 'les signes écrits sont' : 'le signe écrit est'} (en orange) : ${signs.join(', ')}.` : ' Ici, aucun signe n’est écrit : c’est surtout la note de la fin qui indique la nouvelle tonalité.')
        + ` La mélodie finit sur ${noteName(tonic)} (en vert), la tonique de ${name(to)}.`),
      el('p', '', `Dans l'armure de ${name(to)} : ${signatureText(to.key)}.`),
      neighborMap(from, to),
    );
  }
  explanationEl.replaceChildren(...parts);
}

// ——— Son ———

function playMelody(): void {
  if (!modulation) return;
  modulation.measures.flat().forEach((note: ResolvedNote, i) => playMidi(note.midi, BEAT * 0.9, i * BEAT));
}

function next(): void {
  if (!done || position >= SERIES_LENGTH - 1) return;
  position++;
  newQuestion();
}

for (const select of [exerciseEl, modesEl, maxKeyEl, clefEl]) select.addEventListener('change', newSeries);
newSeriesEl.addEventListener('click', newSeries);
nextEl.addEventListener('click', next);
listenEl.addEventListener('click', playMelody);

// Aide-mémoire : la carte des voisines de Do majeur.
$<HTMLDivElement>('memo-map').append(neighborMap({ key: 0, mode: 'major' }, null));

await loadStaffFonts();
newSeries();
