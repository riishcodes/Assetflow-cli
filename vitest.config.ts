import { defineConfig } from 'vitest/config';

// Coverage thresholds are a RATCHET, not an aspiration: they are set to the
// measured floor of the current suite and may only be raised. Raise them in the
// same commit that adds the tests, never lower them to make CI green.
// Measured 2026-11-26 (after the contracts work): 55.02% lines/statements,
// 74.58% branches, 57.50% funcs. Raised in the same commit that added the tests.
export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      thresholds: {
        lines: 55,
        functions: 57,
        branches: 74,
        statements: 55
      }
    }
  }
});
