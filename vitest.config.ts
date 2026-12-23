import { defineConfig } from 'vitest/config';

export default defineConfig({
  // apps/web/tsconfig.json sets jsx "preserve" for Next.js; tests need JSX compiled.
  oxc: { jsx: { runtime: 'automatic' } },
  test: {
    include: ['packages/*/test/**/*.test.ts', 'apps/*/test/**/*.test.ts'],
    environment: 'node',
    // The suite runs many PGlite databases in parallel; the 5 s default is too tight under that load.
    testTimeout: 30_000,
    // Each test file replays every migration into a fresh PGlite database; under coverage
    // instrumentation that setup exceeds the 10 s default.
    hookTimeout: 60_000,
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/**/*.ts', 'apps/*/src/**/*.ts'],
      // Process entry points run in their own process; they are verified by
      // process-level checks (see docs/evidence), not in-process coverage.
      // Generated design-token output is not hand-written code.
      exclude: [
        'apps/api/src/main.ts',
        'packages/test-coordinator/src/worker.ts',
        'packages/design-tokens/src/cli.ts',
        'apps/web/src/design/**',
      ],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
});
