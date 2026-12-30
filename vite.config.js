import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The build is one self-contained page. It stays readable, so anyone can inspect it.
const unused = new URL('./src/lib/unused.js', import.meta.url).pathname;

/** The commit the page is built from, for the About dialog. Build after committing, so it names the right one. */
function version() {
  const git = (command) => execSync(`git ${command}`, { encoding: 'utf8' }).trim();
  try {
    return {
      commit: git('rev-parse --short HEAD'),
      date: git('log -1 --format=%cs'), // the commit's date, such as 2026-12-30
      isChanged: git('status --porcelain') !== '',
    };
  } catch {
    return null; // not built from a git checkout
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), viteSingleFile()],
  // jsPDF can also turn web pages into PDFs. This page doesn't, so those parts are left out.
  resolve: { alias: { html2canvas: unused, canvg: unused, dompurify: unused } },
  build: { minify: false },
  define: { __VERSION__: JSON.stringify(version()) },
});
