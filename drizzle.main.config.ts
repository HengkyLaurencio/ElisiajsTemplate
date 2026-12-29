import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/common/db/main/schema/index.ts',
  out: './drizzle/main',
});
