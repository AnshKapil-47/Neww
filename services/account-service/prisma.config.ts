import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    // `prisma generate` does not connect; a placeholder keeps it working without a configured DB.
    url: process.env['DATABASE_URL'] ?? 'postgresql://postgres:postgres@localhost:5432/account_db',
  },
});
