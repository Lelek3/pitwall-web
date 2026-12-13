import { defineConfig } from 'vite'

// Relative Pfade, damit die Seite auf GitHub Pages unter /<repository>/ läuft.
export default defineConfig({
  base: './',
  build: { target: 'es2022' },
})
