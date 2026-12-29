import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const proxy = { '/api': process.env.API_URL ?? 'http://localhost:3000' };

export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: { codeSplitting: { groups: [{ name: 'libraries', test: /node_modules/ }] } },
    },
  },
  server: { port: 5480, strictPort: true, proxy },
  preview: {
    proxy,
    headers: { 'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'" },
  },
});
