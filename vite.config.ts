import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  server: { hmr: false },
  build: {
    target: 'es2022',
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three-core', test: /three[\\/]build[\\/]three\.core/ },
            { name: 'three-webgl', test: /three[\\/]build[\\/]three\.module/ },
            { name: 'three-loaders', test: /three[\\/]examples/ },
            // A graphics-only update can reuse the same catalogue and menu translations.
            { name: 'catalog', test: /src[\\/](?:ui[\\/]locales[\\/]|world[\\/]catalog\.ts)/ },
          ],
        },
      },
    },
  },
})
