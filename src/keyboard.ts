// Clavier de piano d'une octave (Do → Si), en DOM.
import { KEY_NAMES } from './music';

const WHITE = [0, 2, 4, 5, 7, 9, 11];
/** Touches noires : classe de hauteur → index de la touche blanche à sa gauche. */
const BLACK: Record<number, number> = { 1: 0, 3: 1, 6: 3, 8: 4, 10: 5 };

export interface Keyboard {
  flash(pitchClass: number, kind: 'good' | 'bad'): void;
  setEnabled(enabled: boolean): void;
}

export function createKeyboard(container: HTMLElement, onPress: (pitchClass: number) => void): Keyboard {
  container.innerHTML = '';
  container.classList.add('keyboard');
  const keys = new Map<number, HTMLButtonElement>();

  const makeKey = (pitchClass: number, black: boolean) => {
    const key = document.createElement('button');
    key.type = 'button';
    key.className = black ? 'key black' : 'key white';
    key.setAttribute('aria-label', KEY_NAMES[pitchClass]);
    const label = document.createElement('span');
    label.className = 'key-label';
    label.innerHTML = KEY_NAMES[pitchClass].replace(' / ', '<br>');
    key.append(label);
    key.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      if (!key.disabled) onPress(pitchClass);
    });
    keys.set(pitchClass, key);
    return key;
  };

  WHITE.forEach((pc) => container.append(makeKey(pc, false)));
  for (const [pc, whiteIndex] of Object.entries(BLACK)) {
    const key = makeKey(Number(pc), true);
    key.style.setProperty('--slot', String(whiteIndex + 1));
    container.append(key);
  }

  return {
    flash(pitchClass, kind) {
      const key = keys.get(pitchClass);
      if (!key) return;
      key.classList.remove('good', 'bad');
      void key.offsetWidth; // relance l'animation si la même touche est rejouée
      key.classList.add(kind);
    },
    setEnabled(enabled) {
      keys.forEach((key) => { key.disabled = !enabled; });
    },
  };
}
