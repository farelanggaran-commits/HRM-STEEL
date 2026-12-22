/**
 * build-standalone.mjs
 * Mem-build HRM-STEEL Digital Twin menjadi 1 file HTML mandiri (IIFE + inline CSS/JS)
 * sehingga dapat langsung dibuka dengan double-click (protokol file://) di Chrome/Edge
 * tanpa server lokal dan tanpa error CORS module, sekaligus tetap cocok untuk Netlify Drop.
 */
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'dist-standalone');
const targetDir = path.join(root, 'produk-ai');

await build({
  root,
  configFile: false,
  plugins: [react(), tailwindcss()],
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  build: {
    outDir,
    emptyOutDir: true,
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    chunkSizeWarningLimit: 5000,
    lib: {
      entry: path.join(root, 'src', 'main.jsx'),
      name: 'HrmSteelApp',
      formats: ['iife'],
      fileName: () => 'app.iife.js',
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
});

const jsPath = path.join(outDir, 'app.iife.js');
const cssFiles = fs.readdirSync(outDir).filter((f) => f.endsWith('.css'));
if (!fs.existsSync(jsPath) || cssFiles.length === 0) {
  throw new Error(`Output standalone tidak lengkap: js=${fs.existsSync(jsPath)}, css=${cssFiles.join(',')}`);
}

const css = fs.readFileSync(path.join(outDir, cssFiles[0]), 'utf8');
// Escape </script> dan <!-- agar aman di dalam tag <script> inline
const js = fs
  .readFileSync(jsPath, 'utf8')
  .replace(/<\/script/gi, '<\\/script')
  .replace(/<!--/g, '<\\!--');

const faviconSvg = fs.readFileSync(path.join(root, 'public', 'favicon.svg'), 'utf8').trim();
const faviconDataUri = `data:image/svg+xml,${encodeURIComponent(faviconSvg)}`;

const seoDescription =
  'HRM-STEEL adalah aplikasi web 3D Digital Twin pabrik Hot Rolling Mill baja (300.000 ton/tahun) dengan simulasi neraca massa, energi, PFD interaktif, dan visualisasi Three.js oleh Farel Anggara, S1 Teknik Mesin, Universitas Muhammadiyah Yogyakarta (UMY).';
const seoTitle = 'HRM-STEEL — 3D Digital Twin Hot Rolling Mill | Farel Anggara (UMY)';
const jsonLd = JSON.stringify({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Person',
      '@id': 'https://tugas-ai-mkwu.vercel.app/#author',
      name: 'Farel Anggara',
      affiliation: {
        '@type': 'Organization',
        name: 'Universitas Muhammadiyah Yogyakarta',
      },
      url: 'https://tugas-ai-mkwu.vercel.app/',
      sameAs: ['https://github.com/farelanggaran-commits'],
    },
    {
      '@type': 'SoftwareApplication',
      '@id': 'https://tugas-ai-mkwu.vercel.app/#software',
      name: 'HRM-STEEL 3D Digital Twin',
      description:
        'Aplikasi web 3D Digital Twin pabrik Hot Rolling Mill baja (300.000 ton/tahun) dengan simulasi neraca massa, energi, PFD interaktif, mode cutaway, dan visualisasi termal inframerah.',
      author: {
        '@id': 'https://tugas-ai-mkwu.vercel.app/#author',
      },
      applicationCategory: 'EducationalApplication',
      operatingSystem: 'Web Browser',
      url: 'https://tugas-ai-mkwu.vercel.app/',
      codeRepository: 'https://github.com/farelanggaran-commits/HRM-STEEL',
      license: 'https://opensource.org/licenses/MIT',
    },
  ],
});

const html = `<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="${faviconDataUri}" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <title>${seoTitle}</title>
    <meta name="author" content="Farel Anggara" />
    <meta name="description" content="${seoDescription}" />
    <meta name="robots" content="index, follow" />
    <link rel="canonical" href="https://tugas-ai-mkwu.vercel.app/" />
    <meta property="og:type" content="website" />
    <meta property="og:locale" content="id_ID" />
    <meta property="og:site_name" content="HRM-STEEL Digital Twin" />
    <meta property="og:title" content="${seoTitle}" />
    <meta property="og:description" content="${seoDescription}" />
    <meta property="og:url" content="https://tugas-ai-mkwu.vercel.app/" />
    <meta name="twitter:card" content="summary" />
    <meta name="twitter:title" content="${seoTitle}" />
    <meta name="twitter:description" content="${seoDescription}" />
    <script type="application/ld+json">${jsonLd}</script>
    <style>${css}</style>
  </head>
  <body>
    <div id="root"></div>
    <script>${js}</script>
  </body>
</html>
`;

// Tulis ke tugas-ai-mkwu/produk-ai/index.html (JANGAN hapus folder laporan/ & video/ di dalamnya)
fs.mkdirSync(targetDir, { recursive: true });
fs.rmSync(path.join(targetDir, 'index.html'), { force: true });
fs.writeFileSync(path.join(targetDir, 'index.html'), html, 'utf8');
fs.rmSync(outDir, { recursive: true, force: true });

console.log(
  `Standalone HTML selesai: ${path.join(targetDir, 'index.html')} (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB)`,
);
