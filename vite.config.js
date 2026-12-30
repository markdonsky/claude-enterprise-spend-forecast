import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The build is one self-contained page. It stays readable, so anyone can inspect it.
const unused = new URL('./src/lib/unused.js', import.meta.url).pathname;

export default defineConfig({
  base: './',
  plugins: [react(), viteSingleFile()],
  // jsPDF can also turn web pages into PDFs. This page doesn't, so those parts are left out.
  resolve: { alias: { html2canvas: unused, canvg: unused, dompurify: unused } },
  build: { minify: false },
});
