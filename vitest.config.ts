import { defineConfig } from 'vitest/config';

// Coverage thresholds are a RATCHET, not an aspiration: they are set to the
// measured floor of the current suite and may only be raised. Raise them in the
// same commit that adds the tests, never lower them to make CI green.
// Measured 2026-11-26 on product code only (src/**, tests excluded):
// 53.79% lines/statements, 74.06% branches, 55.84% functions. The earlier
// 55/74/57 reading counted the test files as covered code, which inflated it;
// this is the honest floor. Raise it only in the commit that adds tests.
export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      // Measure the product, not the harness: bench/ and scripts/ are tools that
      // run outside the test process, so counting them as uncovered is noise.
      include: ['src/**/*.ts'],
      exclude: ['src/tests/**'],
      thresholds: {
        lines: 53,
        functions: 55,
        branches: 74,
        statements: 53
      }
    }
  }
});
