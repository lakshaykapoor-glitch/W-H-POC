import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// SWC keeps decorator metadata, which NestJS dependency injection needs (esbuild drops it).
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
    environment: 'node',
    // Booting the Nest app in beforeAll takes ~1 s alone but can exceed the 10 s default when
    // the whole monorepo runs its tests in parallel.
    hookTimeout: 30_000,
  },
});
