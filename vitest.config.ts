import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts', 'apps/*/test/**/*.test.ts'],
    environment: 'node',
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
