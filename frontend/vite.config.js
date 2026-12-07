import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the PHP API runs on :8000 (see backend/README). Vite forwards /api and /uploads to it.
const api = process.env.VITE_API_PROXY || 'http://127.0.0.1:8000';

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': api, '/uploads': api, '/sitemap.xml': api } },
  build: {
    target: 'es2020',
    rollupOptions: {
      output: {
        // React and the icon set change rarely: separate files stay cached in browsers across our releases.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler|@remix-run)[\\/]/.test(id)) return 'react';
          if (id.includes('lucide-react')) return 'icons';
          return undefined;
        },
      },
    },
  },
});
