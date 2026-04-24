import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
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
    host: '127.0.0.1',
    port: 5173,
    allowedHosts: true,
    hmr: {
      overlay: true,
      clientPort: 5173,
      timeout: 30000,
    },
    watch: {
      usePolling: true,
      interval: 300,
    },
    fs: {
      strict: false,
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/tests/setup.js',
  },
})
