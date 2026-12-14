// Rendu de la portée avec VexFlow (police Bravura embarquée, aucun accès réseau).
import {
  Accidental, Annotation, AnnotationVerticalJustify, Barline, Formatter, Renderer, Stave, StaveNote, Voice,
} from 'vexflow/bravura';
import { keySignatureNotes, noteName, staffIndex, type Clef, type KeySignature, type Letter, type ResolvedNote } from './music';

export type NoteState = 'pending' | 'current' | 'correct' | 'corrected';

const COLORS: Record<NoteState, string> = {
  pending: '#1f2937',
  current: '#2563eb',
  correct: '#16a34a',
  corrected: '#ea580c',
};

const ACCIDENTAL_CODE = { sharp: '#', flat: 'b', natural: 'n' } as const;

const WIDTH = 720;
const STAVE_Y = 45; // haut de la première portée (VexFlow réserve de la place au-dessus des lignes)
const LINE_HEIGHT = 165; // écart entre deux lignes de portée
const BOTTOM_SPACE = 160; // place sous la dernière portée : lignes supplémentaires et noms des notes
const MARGIN = 10;
export const MEASURES_PER_LINE = 2;

/** Nom VexFlow de la tonalité majeure correspondant à chaque armure. */
const VEXFLOW_KEYS: Record<number, string> = {
  [-7]: 'Cb', [-6]: 'Gb', [-5]: 'Db', [-4]: 'Ab', [-3]: 'Eb', [-2]: 'Bb', [-1]: 'F', 0: 'C',
  1: 'G', 2: 'D', 3: 'A', 4: 'E', 5: 'B', 6: 'F#', 7: 'C#',
};

/** Attend que les polices musicales soient prêtes avant le premier rendu. */
export async function loadStaffFonts(): Promise<void> {
  await Promise.all([document.fonts.load('30px Bravura'), document.fonts.load('14px Academico')]);
}

export function renderStaff(
  container: HTMLElement,
  clef: Clef,
  keySignature: KeySignature,
  measures: ResolvedNote[][],
  states: NoteState[],
): void {
  container.innerHTML = '';
  const lines = Math.ceil(measures.length / MEASURES_PER_LINE);
  const height = STAVE_Y + (lines - 1) * LINE_HEIGHT + BOTTOM_SPACE;
  const renderer = new Renderer(container as HTMLDivElement, Renderer.Backends.SVG);
  renderer.resize(WIDTH, height);
  const ctx = renderer.getContext();

  const svg = container.querySelector('svg')!;
  svg.setAttribute('viewBox', `0 0 ${WIDTH} ${height}`);
  // VexFlow fixe une taille en pixels : on la retire pour que la portée suive la largeur de la page.
  svg.removeAttribute('width');
  svg.removeAttribute('height');
  svg.removeAttribute('style');
  container.style.removeProperty('width');
  container.style.removeProperty('height');

  const perLine = Math.min(MEASURES_PER_LINE, measures.length);
  let x = MARGIN;
  let noteArea = 0;
  let index = 0;
  let highlight: { note: StaveNote; stave: Stave } | null = null;

  measures.forEach((measure, m) => {
    const line = Math.floor(m / MEASURES_PER_LINE);
    const y = STAVE_Y + line * LINE_HEIGHT;
    let stave: Stave;

    if (m % MEASURES_PER_LINE === 0) {
      // Chaque ligne recommence par la clé et l'armure ; la mesure n'est indiquée qu'au début.
      // On mesure ce début de ligne pour laisser la même place aux notes dans chaque mesure.
      x = MARGIN;
      stave = new Stave(x, y, WIDTH).addClef(clef).addKeySignature(VEXFLOW_KEYS[keySignature]);
      if (line === 0) stave.addTimeSignature(`${measure.length}/4`);
      const header = stave.getNoteStartX() - x;
      noteArea = (WIDTH - 2 * MARGIN - header) / perLine;
      stave.setWidth(header + noteArea);
    } else {
      stave = new Stave(x, y, noteArea);
    }
    if (m === measures.length - 1) stave.setEndBarType(Barline.type.END);
    stave.setContext(ctx).draw();
    x += stave.getWidth();

    const notes = measure.map((note) => {
      const state = states[index++];
      const color = COLORS[state];
      const staveNote = new StaveNote({
        keys: [`${note.letter.toLowerCase()}/${note.octave}`],
        duration: 'q',
        clef,
        autoStem: true,
      });
      if (note.accidental) {
        staveNote.addModifier(new Accidental(ACCIDENTAL_CODE[note.accidental]).setStyle({ fillStyle: color }), 0);
      }
      if (state === 'correct' || state === 'corrected') {
        const label = new Annotation(noteName(note))
          .setVerticalJustification(AnnotationVerticalJustify.BOTTOM)
          .setFont('Academico', 15, 'bold');
        label.setStyle({ fillStyle: color });
        staveNote.addModifier(label, 0);
      }
      staveNote.setStyle({ fillStyle: color, strokeStyle: color });
      staveNote.setLedgerLineStyle({ strokeStyle: color, lineWidth: 1.4 });
      if (state === 'current') highlight = { note: staveNote, stave };
      return staveNote;
    });

    const voice = new Voice({ numBeats: notes.length, beatValue: 4 }).addTickables(notes);
    new Formatter().joinVoices([voice]).formatToStave([voice], stave);
    voice.draw(ctx, stave);
  });

  if (highlight) drawHighlight(svg, highlight);
}

/** Bande colorée derrière la note à identifier. */
function drawHighlight(svg: SVGSVGElement, { note, stave }: { note: StaveNote; stave: Stave }): void {
  const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  const left = note.getAbsoluteX() - 10;
  const top = stave.getYForLine(-3.5);
  const bottom = stave.getYForLine(7.5);
  rect.setAttribute('x', String(left));
  rect.setAttribute('y', String(top));
  rect.setAttribute('width', String(note.getGlyphWidth() + 20));
  rect.setAttribute('height', String(bottom - top));
  rect.setAttribute('rx', '8');
  rect.setAttribute('class', 'current-note');
  svg.insertBefore(rect, svg.firstChild);
}

const KEY_STAFF_WIDTH = 220;
const KEY_STAFF_HEIGHT = 115;

/**
 * Portée réduite à la clé et à l'armure, pour l'exercice sur les armures.
 * Les altérations des notes déjà trouvées sont colorées en vert.
 */
export function renderKeySignatureStaff(
  container: HTMLElement,
  clef: Clef,
  keySignature: KeySignature,
  found: Letter[],
): void {
  container.innerHTML = '';
  const renderer = new Renderer(container as HTMLDivElement, Renderer.Backends.SVG);
  renderer.resize(KEY_STAFF_WIDTH, KEY_STAFF_HEIGHT);
  const ctx = renderer.getContext();

  const svg = container.querySelector('svg')!;
  svg.setAttribute('viewBox', `0 0 ${KEY_STAFF_WIDTH} ${KEY_STAFF_HEIGHT}`);
  svg.removeAttribute('width');
  svg.removeAttribute('height');
  svg.removeAttribute('style');
  container.style.removeProperty('width');
  container.style.removeProperty('height');

  new Stave(MARGIN, 5, KEY_STAFF_WIDTH - 2 * MARGIN)
    .addClef(clef)
    .addKeySignature(VEXFLOW_KEYS[keySignature])
    .setEndBarType(Barline.type.NONE)
    .setContext(ctx)
    .draw();

  // VexFlow écrit chaque altération de l'armure comme un glyphe, dans l'ordre de l'armure.
  const glyphs = svg.querySelectorAll<SVGTextElement>('.vf-keysignature text');
  keySignatureNotes(keySignature).forEach((letter, i) => {
    if (found.includes(letter)) glyphs[i]?.style.setProperty('fill', COLORS.correct);
  });
}

const INTERVAL_STAFF_WIDTH = 260;
const INTERVAL_STAFF_HEIGHT = 150;

/**
 * Portée sans armure pour les intervalles et les accords : des rondes l'une après l'autre (mélodique)
 * ou superposées en un accord (harmonique).
 */
export function renderIntervalStaff(
  container: HTMLElement,
  clef: Clef,
  notes: ResolvedNote[],
  harmonic: boolean,
  state: NoteState,
): void {
  container.innerHTML = '';
  const renderer = new Renderer(container as HTMLDivElement, Renderer.Backends.SVG);
  renderer.resize(INTERVAL_STAFF_WIDTH, INTERVAL_STAFF_HEIGHT);
  const ctx = renderer.getContext();

  const svg = container.querySelector('svg')!;
  svg.setAttribute('viewBox', `0 0 ${INTERVAL_STAFF_WIDTH} ${INTERVAL_STAFF_HEIGHT}`);
  svg.removeAttribute('width');
  svg.removeAttribute('height');
  svg.removeAttribute('style');
  container.style.removeProperty('width');
  container.style.removeProperty('height');

  const stave = new Stave(MARGIN, 10, INTERVAL_STAFF_WIDTH - 2 * MARGIN).addClef(clef);
  stave.setContext(ctx).draw();

  const color = COLORS[state];
  const done = state === 'correct' || state === 'corrected';
  const key = (note: ResolvedNote) => `${note.letter.toLowerCase()}/${note.octave}`;
  const style = (staveNote: StaveNote) => {
    staveNote.setStyle({ fillStyle: color, strokeStyle: color });
    staveNote.setLedgerLineStyle({ strokeStyle: color, lineWidth: 1.4 });
    return staveNote;
  };
  const label = (text: string) => new Annotation(text)
    .setVerticalJustification(AnnotationVerticalJustify.BOTTOM)
    .setFont('Academico', 13, 'bold')
    .setStyle({ fillStyle: color });

  let staveNotes: StaveNote[];
  if (harmonic) {
    // Les notes forment un accord ; VexFlow décale lui-même les têtes d'une seconde.
    const sorted = [...notes].sort((a, b) => staffIndex(a.letter, a.octave) - staffIndex(b.letter, b.octave));
    const chord = new StaveNote({ keys: sorted.map(key), duration: 'w', clef });
    sorted.forEach((note, i) => {
      if (note.accidental) chord.addModifier(new Accidental(ACCIDENTAL_CODE[note.accidental]).setStyle({ fillStyle: color }), i);
    });
    if (done) chord.addModifier(label(sorted.map(noteName).join(' – ')), 0);
    staveNotes = [style(chord)];
  } else {
    staveNotes = notes.map((note) => {
      const staveNote = new StaveNote({ keys: [key(note)], duration: 'w', clef });
      if (note.accidental) staveNote.addModifier(new Accidental(ACCIDENTAL_CODE[note.accidental]).setStyle({ fillStyle: color }), 0);
      if (done) staveNote.addModifier(label(noteName(note)), 0);
      return style(staveNote);
    });
  }

  const voice = new Voice({ numBeats: 4 * staveNotes.length, beatValue: 4 }).addTickables(staveNotes);
  new Formatter().joinVoices([voice]).formatToStave([voice], stave);
  voice.draw(ctx, stave);
}

const SCALE_STAFF_WIDTH = 520;
const SCALE_STAFF_HEIGHT = 160;

/** Une note de gamme à dessiner : position, altération, et si son altération est déjà connue. */
export interface ScaleStaffNote {
  letter: Letter;
  octave: number;
  alteration: number;
  revealed: boolean; // l'altération est affichée (tonique, ou degré déjà trouvé)
  state: NoteState;
  label?: string; // nom écrit sous la note
}

/** Portée de l'exercice sur les gammes : huit rondes sans armure, la note en cours surlignée. */
export function renderScaleStaff(container: HTMLElement, clef: Clef, notes: ScaleStaffNote[]): void {
  container.innerHTML = '';
  const renderer = new Renderer(container as HTMLDivElement, Renderer.Backends.SVG);
  renderer.resize(SCALE_STAFF_WIDTH, SCALE_STAFF_HEIGHT);
  const ctx = renderer.getContext();

  const svg = container.querySelector('svg')!;
  svg.setAttribute('viewBox', `0 0 ${SCALE_STAFF_WIDTH} ${SCALE_STAFF_HEIGHT}`);
  svg.removeAttribute('width');
  svg.removeAttribute('height');
  svg.removeAttribute('style');
  container.style.removeProperty('width');
  container.style.removeProperty('height');

  const stave = new Stave(MARGIN, 15, SCALE_STAFF_WIDTH - 2 * MARGIN).addClef(clef);
  stave.setEndBarType(Barline.type.END).setContext(ctx).draw();

  let highlight: { note: StaveNote; stave: Stave } | null = null;
  const staveNotes = notes.map((note) => {
    const color = COLORS[note.state];
    const staveNote = new StaveNote({ keys: [`${note.letter.toLowerCase()}/${note.octave}`], duration: 'w', clef });
    if (note.revealed && note.alteration !== 0) {
      const code = note.alteration === 1 ? ACCIDENTAL_CODE.sharp : ACCIDENTAL_CODE.flat;
      staveNote.addModifier(new Accidental(code).setStyle({ fillStyle: color }), 0);
    }
    if (note.label) {
      const label = new Annotation(note.label)
        .setVerticalJustification(AnnotationVerticalJustify.BOTTOM)
        .setFont('Academico', 13, 'bold');
      label.setStyle({ fillStyle: color });
      staveNote.addModifier(label, 0);
    }
    staveNote.setStyle({ fillStyle: color, strokeStyle: color });
    staveNote.setLedgerLineStyle({ strokeStyle: color, lineWidth: 1.4 });
    if (note.state === 'current') highlight = { note: staveNote, stave };
    return staveNote;
  });

  const voice = new Voice({ numBeats: 4 * staveNotes.length, beatValue: 4 }).addTickables(staveNotes);
  new Formatter().joinVoices([voice]).formatToStave([voice], stave);
  voice.draw(ctx, stave);
  if (highlight) drawHighlight(svg, highlight);
}

/** Portée de l'exercice sur les accords : toutes les notes superposées. */
export function renderChordStaff(container: HTMLElement, clef: Clef, notes: ResolvedNote[], state: NoteState): void {
  renderIntervalStaff(container, clef, notes, true, state);
}
