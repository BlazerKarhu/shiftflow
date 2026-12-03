import { randomUUID } from 'node:crypto'
import { openDatabase } from '../database/database.ts'
import { migrateDatabase } from '../database/migrate.ts'
import { seedDemo } from '../database/seed-demo.ts'
import { DemoError } from './demo-error.ts'

export interface DemoSessionOptions {
  maxSessions?: number
  idleTimeoutMs?: number
  now?: () => number
}

type DemoDatabase = ReturnType<typeof openDatabase>

interface Session {
  database: DemoDatabase
  lastUsedAt: number
  activeRequests: number
}

export function createDemoSessions({
  maxSessions = 100,
  idleTimeoutMs = 30 * 60 * 1000,
  now = Date.now,
}: DemoSessionOptions = {}) {
  const sessions = new Map<string, Session>()

  function isExpired(session: Session, timestamp: number) {
    return session.activeRequests === 0 && timestamp - session.lastUsedAt >= idleTimeoutMs
  }

  async function expireSessions() {
    const timestamp = now()
    const closing: Promise<void>[] = []
    for (const [id, session] of sessions) {
      if (isExpired(session, timestamp)) {
        sessions.delete(id)
        closing.push(session.database.destroy())
      }
    }
    await Promise.all(closing)
  }

  return {
    async create(): Promise<string> {
      await expireSessions()
      if (sessions.size >= maxSessions) throw new DemoError('DEMO_CAPACITY_REACHED')

      const sessionId = randomUUID()
      const database = openDatabase(':memory:')
      const session: Session = { database, lastUsedAt: now(), activeRequests: 1 }
      sessions.set(sessionId, session)
      try {
        await migrateDatabase(database)
        await seedDemo(database)
        return sessionId
      } catch (error) {
        sessions.delete(sessionId)
        await database.destroy()
        throw error
      } finally {
        session.lastUsedAt = now()
        session.activeRequests = 0
      }
    },

    async use<T>(sessionId: string, operation: (database: DemoDatabase) => Promise<T>): Promise<T> {
      const session = sessions.get(sessionId)
      if (!session) throw new DemoError('DEMO_SESSION_EXPIRED')
      if (isExpired(session, now())) {
        sessions.delete(sessionId)
        await session.database.destroy()
        throw new DemoError('DEMO_SESSION_EXPIRED')
      }

      session.activeRequests += 1
      try {
        return await operation(session.database)
      } finally {
        session.activeRequests -= 1
        session.lastUsedAt = now()
      }
    },

    async close(): Promise<void> {
      await Promise.all([...sessions.values()].map(({ database }) => database.destroy()))
      sessions.clear()
    },
  }
}
