// Rythmes : figures de durée, génération de mesures, comptage et évaluation des frappes (logique pure).

export type TimeSignature = '2/4' | '3/4' | '4/4';
export type RhythmLevel = 1 | 2 | 3;

/** Une figure de la mesure, en doubles croches (une noire = 4). */
export interface RhythmEvent {
  units: number;
  rest: boolean;
}

export const UNITS_PER_BEAT = 4;
export const TIME_SIGNATURES: TimeSignature[] = ['2/4', '3/4', '4/4'];

export function beatsIn(timeSignature: TimeSignature): number {
  return Number(timeSignature[0]);
}

export interface Figure extends RhythmEvent {
  name: string;
  level: RhythmLevel; // premier niveau où la figure apparaît
}

/** Figures proposées, des plus longues aux plus courtes. Pas de silence pointé, pour rester simple. */
export const FIGURES: Figure[] = [
  { units: 16, rest: false, name: 'ronde', level: 1 },
  { units: 12, rest: false, name: 'blanche pointée', level: 2 },
  { units: 8, rest: false, name: 'blanche', level: 1 },
  { units: 6, rest: false, name: 'noire pointée', level: 3 },
  { units: 4, rest: false, name: 'noire', level: 1 },
  { units: 3, rest: false, name: 'croche pointée', level: 3 },
  { units: 2, rest: false, name: 'croche', level: 2 },
  { units: 1, rest: false, name: 'double croche', level: 3 },
  { units: 16, rest: true, name: 'pause', level: 1 },
  { units: 8, rest: true, name: 'demi-pause', level: 1 },
  { units: 4, rest: true, name: 'soupir', level: 1 },
  { units: 2, rest: true, name: 'demi-soupir', level: 2 },
  { units: 1, rest: true, name: 'quart de soupir', level: 3 },
];

export function figureFor(event: RhythmEvent): Figure {
  const figure = FIGURES.find((f) => f.units === event.units && f.rest === event.rest);
  if (!figure) throw new Error(`Figure inconnue : ${event.units}${event.rest ? ' (silence)' : ''}`);
  return figure;
}

export function figuresFor(level: RhythmLevel, rest: boolean): Figure[] {
  return FIGURES.filter((f) => f.rest === rest && f.level <= level);
}

/** Durée en temps (une noire = 1 temps), ex. 2 → « ½ temps », 6 → « 1 temps ½ ». */
export function durationText(units: number): string {
  const whole = Math.floor(units / UNITS_PER_BEAT);
  const fraction = ['', '¼', '½', '¾'][units % UNITS_PER_BEAT];
  if (whole === 0) return `${fraction} ${fraction === '½' ? '' : 'de '}temps`.replace('  ', ' ');
  return fraction ? `${whole} temps ${fraction}` : `${whole} temps`;
}

/** Morceaux de mesure : une ou plusieurs figures qui commencent sur un temps. */
interface Chunk {
  units: number[];
  level: RhythmLevel;
  /** Peut commencer au temps `beat` (0 = premier temps) d'une mesure de `beats` temps ? */
  fits?: (beat: number, beats: number) => boolean;
}

const CHUNKS: Chunk[] = [
  { units: [4], level: 1 },
  // Une blanche (ou noire pointée + croche) commence sur un temps fort en 4/4.
  { units: [8], level: 1, fits: (beat, beats) => beats !== 4 || beat % 2 === 0 },
  { units: [16], level: 1, fits: (beat, beats) => beats === 4 && beat === 0 },
  { units: [12], level: 2, fits: (beat) => beat === 0 },
  { units: [2, 2], level: 2 },
  { units: [6, 2], level: 3, fits: (beat, beats) => beats !== 4 || beat % 2 === 0 },
  { units: [2, 1, 1], level: 3 },
  { units: [1, 1, 2], level: 3 },
  { units: [1, 1, 1, 1], level: 3 },
  { units: [3, 1], level: 3 },
];

const REST_CHANCE = 0.18;

type Rng = () => number;

/** Une mesure remplie temps par temps, avec quelques silences, et au moins deux notes. */
export function generateMeasure(timeSignature: TimeSignature, level: RhythmLevel, rng: Rng = Math.random): RhythmEvent[] {
  const beats = beatsIn(timeSignature);
  for (;;) {
    const events: RhythmEvent[] = [];
    let beat = 0;
    while (beat < beats) {
      const options = CHUNKS.filter((c) => c.level <= level
        && beat + c.units.reduce((a, b) => a + b, 0) / UNITS_PER_BEAT <= beats
        && (!c.fits || c.fits(beat, beats)));
      const chunk = options[Math.floor(rng() * options.length)];
      for (const units of chunk.units) {
        const restable = FIGURES.some((f) => f.rest && f.units === units && f.level <= level);
        events.push({ units, rest: restable && rng() < REST_CHANCE });
      }
      beat += chunk.units.reduce((a, b) => a + b, 0) / UNITS_PER_BEAT;
    }
    if (events.filter((e) => !e.rest).length >= 2) return events;
  }
}

/** Début de chaque figure, en doubles croches depuis le début de la mesure. */
export function onsets(events: RhythmEvent[]): number[] {
  let at = 0;
  return events.map((e) => {
    const start = at;
    at += e.units;
    return start;
  });
}

/** Comptage sous chaque figure : numéro du temps, « et » sur la moitié du temps. */
export function countLabels(events: RhythmEvent[]): string[] {
  return onsets(events).map((at) => {
    const offset = at % UNITS_PER_BEAT;
    if (offset === 0) return String(at / UNITS_PER_BEAT + 1);
    return offset === 2 ? 'et' : '';
  });
}

export type TapResult = 'ok' | 'early' | 'late' | 'missed';

/**
 * Compare les frappes aux attaques attendues (en secondes). Une frappe à moins de `tolerance`
 * est juste ; jusqu'au double, elle est trop tôt ou trop tard ; au-delà, la note est manquée.
 */
export function evaluateTaps(expected: number[], taps: number[], tolerance: number): { results: TapResult[]; extra: number } {
  const used = new Set<number>();
  const results = expected.map((time): TapResult => {
    let best = -1;
    for (let i = 0; i < taps.length; i++) {
      if (used.has(i) || Math.abs(taps[i] - time) > 2 * tolerance) continue;
      if (best === -1 || Math.abs(taps[i] - time) < Math.abs(taps[best] - time)) best = i;
    }
    if (best === -1) return 'missed';
    used.add(best);
    const delta = taps[best] - time;
    if (Math.abs(delta) <= tolerance) return 'ok';
    return delta < 0 ? 'early' : 'late';
  });
  return { results, extra: taps.length - used.size };
}
