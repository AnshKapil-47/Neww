import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    root: import.meta.dirname,
    include: ['*.e2e.test.ts'],
    server: { deps: { inline: [/frontend/] } },
    globalSetup: ['./global-setup.ts'],
    pool: 'forks', // children inherit the env set by global-setup
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 600_000, // docker pull + prisma migrate + build on a cold machine
  },
});
