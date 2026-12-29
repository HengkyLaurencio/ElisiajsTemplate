import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'mysql',
  schema: './src/common/db/catalog/schema/index.ts',
  out: './drizzle/catalog',
});
