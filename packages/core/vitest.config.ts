import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    environmentOptions: {
      jsdom: {
        url: 'https://www.xiaohongshu.com/explore',
      },
    },
    globals: true,
    include: ['tests/**/*.test.ts'],
  },
});
