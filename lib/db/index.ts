import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import { usesTestDatabase } from '@/lib/runtime-mode'
import * as schema from './schema'

const connectionString = usesTestDatabase()
  ? process.env.TEST_DATABASE_URL
  : process.env.DATABASE_URL ??
    process.env.POSTGRES_URL ??
    process.env.POSTGRES_PRISMA_URL ??
    process.env.POSTGRES_URL_NON_POOLING

if (!connectionString) {
  throw new Error(
    usesTestDatabase()
      ? 'TEST_DATABASE_URL is required for development and Preview; refusing to connect to the production database.'
      : 'A PostgreSQL connection string is required. Configure DATABASE_URL.',
  )
}

export const pool = new Pool({ connectionString })

export const db = drizzle(pool, { schema })
