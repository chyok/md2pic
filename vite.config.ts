import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative asset paths keep the build working under any GitHub Pages repository name.
  base: './',
  build: {
    target: 'es2022',
    // Inline KaTeX's WOFF2 fonts into the CSS. The screenshot step has to embed fonts in the
    // image, and data URLs let it do that without network requests, even when offline.
    assetsInlineLimit: (file) => /KaTeX_.*\.woff2$/.test(file),
    // KaTeX is most of the bundle (about 250 kB gzipped in total) and is needed on first paste.
    chunkSizeWarningLimit: 1000,
  },
  test: {
    include: ['tests/unit/**/*.spec.ts'],
    environment: 'jsdom',
    restoreMocks: true,
  },
});
