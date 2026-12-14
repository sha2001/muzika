import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Application multi-pages : une page HTML par exercice.
export default defineConfig({
  build: {
    rolldownOptions: {
      input: {
        lecture: resolve(import.meta.dirname, 'index.html'),
        armures: resolve(import.meta.dirname, 'armures.html'),
        intervalles: resolve(import.meta.dirname, 'intervalles.html'),
        gammes: resolve(import.meta.dirname, 'gammes.html'),
        accords: resolve(import.meta.dirname, 'accords.html'),
        rythmes: resolve(import.meta.dirname, 'rythmes.html'),
        dictee: resolve(import.meta.dirname, 'dictee.html'),
        relatives: resolve(import.meta.dirname, 'relatives.html'),
        voisines: resolve(import.meta.dirname, 'voisines.html'),
        cadences: resolve(import.meta.dirname, 'cadences.html'),
        modes: resolve(import.meta.dirname, 'modes.html'),
        transpositions: resolve(import.meta.dirname, 'transpositions.html'),
      },
    },
  },
});
