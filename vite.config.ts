import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    // O pre-bundle do Vite reescreve o worker do MapLibre e ele falha ao
    // carregar em dev (maplibre-gl-worker.mjs: ERR_FAILED). Sem worker as
    // fontes nunca terminam de carregar e o evento `load` do mapa não
    // dispara. Excluir mantém o pacote no formato original.
    exclude: ['maplibre-gl'],
  },
  server: {
    port: 5173,
  },
});
