import './style.css';
import { checkKeyAnswer, pickKey, type KeyFamily } from './keyquiz';
import {
  LETTERS, SOLFEGE, keySignatureLabel, keySignatureNotes,
  type Clef, type KeySignature, type Letter,
} from './music';
import { loadStaffFonts, renderKeySignatureStaff } from './staff';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const staffEl = $<HTMLDivElement>('key-staff');
const slotsEl = $<HTMLDivElement>('slots');
const messageEl = $<HTMLParagraphElement>('message');
const progressEl = $<HTMLParagraphElement>('progress');
const lettersEl = $<HTMLDivElement>('letters');
const clefEl = $<HTMLSelectElement>('clef');
const familyEl = $<HTMLSelectElement>('family');
const inOrderEl = $<HTMLInputElement>('in-order');
const newKeyEl = $<HTMLButtonElement>('new-key');

let key: KeySignature | null = null;
let found: Letter[] = [];
let errors = 0;
let done = false;

const letterButtons = new Map<Letter, HTMLButtonElement>();
for (const letter of LETTERS) {
  const button = makeButton(SOLFEGE[letter], () => onLetter(letter));
  letterButtons.set(letter, button);
}
const noneButton = makeButton('Aucune altération', onNone);
noneButton.classList.add('none');

function makeButton(label: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'letter';
  button.textContent = label;
  button.addEventListener('click', onClick);
  lettersEl.append(button);
  return button;
}

const altered = () => keySignatureNotes(key ?? 0);
const sign = () => ((key ?? 0) > 0 ? '♯' : '♭');
const alteredName = (letter: Letter) => SOLFEGE[letter] + sign();

function newKey(): void {
  key = pickKey(familyEl.value as KeyFamily, key);
  found = [];
  errors = 0;
  done = false;
  newKeyEl.classList.remove('pulse');
  say(inOrderEl.checked
    ? "Quelles notes cette armure altère-t-elle ? Clique-les dans l'ordre."
    : 'Quelles notes cette armure altère-t-elle ?');
  render();
}

function render(): void {
  renderKeySignatureStaff(staffEl, clefEl.value as Clef, key ?? 0, found);

  // Une case par altération de l'armure, dans l'ordre où elles sont écrites.
  slotsEl.replaceChildren(...altered().map((letter) => {
    const slot = document.createElement('span');
    const isFound = found.includes(letter);
    slot.className = isFound ? 'slot found' : 'slot';
    slot.textContent = isFound ? alteredName(letter) : '?';
    return slot;
  }));

  for (const [letter, button] of letterButtons) {
    button.classList.toggle('found', found.includes(letter));
    button.disabled = done || found.includes(letter);
  }
  noneButton.disabled = done;

  const total = altered().length;
  progressEl.textContent = total > 0
    ? `${found.length} / ${total} trouvées · erreurs : ${errors}`
    : `Erreurs : ${errors}`;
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

function onLetter(letter: Letter): void {
  if (done || key === null) return;
  const button = letterButtons.get(letter)!;
  const answer = checkKeyAnswer(key, found, letter, inOrderEl.checked);

  if (answer === 'already-found') return;
  if (answer === 'correct') {
    found.push(letter);
    flash(button, 'good');
    if (found.length === altered().length) finish();
    else say(`Oui, ${alteredName(letter)}.`, 'good');
    render();
    return;
  }

  errors++;
  flash(button, 'bad');
  if (answer === 'wrong-order') {
    say(`${SOLFEGE[letter]} est bien altéré, mais ce n'est pas le suivant. ${orderReminder()}`, 'bad');
  } else if (key === 0) {
    say("Non : cette armure n'a aucune altération.", 'bad');
  } else {
    say(`Non, ${SOLFEGE[letter]} n'est pas altéré par cette armure. ${errors >= 2 ? hint() : ''}`.trim(), 'bad');
  }
  render();
}

function onNone(): void {
  if (done || key === null) return;
  if (key === 0) {
    flash(noneButton, 'good');
    finish();
  } else {
    errors++;
    flash(noneButton, 'bad');
    say(`Si : regarde les ${key > 0 ? 'dièses' : 'bémols'} écrits juste après la clé.`, 'bad');
  }
  render();
}

function orderReminder(): string {
  return (key ?? 0) > 0
    ? 'Les dièses viennent dans l\'ordre Fa Do Sol Ré La Mi Si.'
    : 'Les bémols viennent dans l\'ordre Si Mi La Ré Sol Do Fa.';
}

function hint(): string {
  return `Indice : compte les signes de l'armure (${Math.abs(key ?? 0)}), puis suis l'ordre. ${orderReminder()}`;
}

function finish(): void {
  done = true;
  const notes = altered().map(alteredName).join(' ');
  const [, tonalities] = keySignatureLabel(key ?? 0).split(' — ');
  say(notes
    ? `Bravo ! ${notes} : c'est l'armure de ${tonalities}.`
    : `Bravo ! Aucune altération : c'est l'armure de ${tonalities}.`, 'good');
  newKeyEl.classList.add('pulse');
}

clefEl.addEventListener('change', render);
familyEl.addEventListener('change', newKey);
inOrderEl.addEventListener('change', newKey);
newKeyEl.addEventListener('click', newKey);

await loadStaffFonts();
newKey();
