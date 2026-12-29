import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const proxy = { '/api': process.env.API_URL ?? 'http://localhost:3000' };

export default defineConfig({
  plugins: [react()],
  server: { port: 5480, strictPort: true, proxy },
  preview: { proxy },
});
