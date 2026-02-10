import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 550,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (
            id.includes('/react/') ||
            id.includes('/react-dom/') ||
            id.includes('/konva/') ||
            id.includes('/react-konva/') ||
            id.includes('/use-image/')
          ) return 'ui-vendor';
          if (id.includes('/jspdf/')) return 'jspdf-vendor';
          if (id.includes('/html-to-image/') || id.includes('/html2canvas/')) return 'html-render-vendor';
          if (id.includes('/ag-psd/')) return 'psd-vendor';
        },
      },
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5000,
    allowedHosts: true,
  },
})
