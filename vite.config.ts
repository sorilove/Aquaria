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
          ],
        },
      },
    },
  },
})
