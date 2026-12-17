import { defineConfig } from 'drizzle-kit';
import dotenv from 'dotenv';
dotenv.config({ quiet: true });

export default defineConfig({
  dialect: 'postgresql',
  schema: './backend/db/schema.ts',
  out: './backend/db/migrations',
  dbCredentials: { url: process.env.DATABASE_URL || 'postgres://qa:qa@localhost:5433/agentic_qa' },
});
