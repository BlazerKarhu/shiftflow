import type { Kysely } from 'kysely'
import { Migrator } from 'kysely/migration'
import type { DatabaseSchema } from './database.ts'
import * as initialSchema from './migrations/001-initial-schema.ts'

export async function migrateDatabase(db: Kysely<DatabaseSchema>): Promise<void> {
  const migrator = new Migrator({
    db,
    provider: {
      async getMigrations() {
        return { '001-initial-schema': initialSchema }
      },
    },
  })

  const { error } = await migrator.migrateToLatest()
  if (error !== undefined) throw error
}
