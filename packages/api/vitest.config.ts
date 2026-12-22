import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // The existing API tests authenticate with mock tokens (`mock:...`). Those are accepted
    // only in development and test, so the suite opts in here.
    env: {
      AUTH_TEST_TOKENS: 'true',
    },
  },
});
