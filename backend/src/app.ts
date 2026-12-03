import fastifyStatic from '@fastify/static'
import Fastify from 'fastify'
import { demoRoutes } from './routes/demo.ts'
import type { DemoSessionOptions } from './services/demo-sessions.ts'

interface AppOptions {
  frontendDirectory?: string
  logger?: boolean
  demoSessions?: DemoSessionOptions
}

export function createApp({ frontendDirectory, logger = false, demoSessions }: AppOptions = {}) {
  const app = Fastify({ logger })

  app.get('/api/health', async () => ({ status: 'ok' }))
  app.register(demoRoutes, { prefix: '/api', sessions: demoSessions })

  if (frontendDirectory) {
    app.register(fastifyStatic, { root: frontendDirectory })
  }

  return app
}
