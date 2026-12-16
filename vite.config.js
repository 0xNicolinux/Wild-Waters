import { defineConfig } from 'vite';

// three.js vai para um bloco próprio: o código do jogo muda a cada commit,
// a biblioteca não, então o navegador reaproveita o bloco em cache.
export default defineConfig({
  build: {
    chunkSizeWarningLimit: 800, // o bloco do three.js (~730 kB) é a própria biblioteca
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }],
        },
      },
    },
  },
});
