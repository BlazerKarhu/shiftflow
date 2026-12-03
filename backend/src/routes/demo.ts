import type { FastifyPluginAsync, FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { DemoErrorResponse, DemoSession } from '../../../shared/types/demo-api.ts'
import { DemoError } from '../services/demo-error.ts'
import { assignReplacement, getDemoSnapshot, getReplacementOptions, registerAbsence, resetDemo } from '../services/demo-schedule.ts'
import { createDemoSessions } from '../services/demo-sessions.ts'
import type { DemoSessionOptions } from '../services/demo-sessions.ts'

const employeeInput = z.strictObject({ employeeId: z.int().positive() })
const shiftParams = z.object({
  shiftId: z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.int().positive()),
})
const sessionIdSchema = z.uuid()

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value)
  if (!result.success) throw new DemoError('INVALID_REQUEST')
  return result.data
}

function requireSessionId(request: FastifyRequest): string {
  const header = request.headers['x-demo-session']
  if (header === undefined) throw new DemoError('DEMO_SESSION_REQUIRED')
  const result = sessionIdSchema.safeParse(header)
  if (!result.success) throw new DemoError('DEMO_SESSION_EXPIRED')
  return result.data
}

export const demoRoutes: FastifyPluginAsync<{ sessions?: DemoSessionOptions }> = async (app, options) => {
  const sessions = createDemoSessions(options.sessions)
  app.addHook('onClose', () => sessions.close())
  app.addHook('onRequest', async (_request, reply) => {
    reply.header('Cache-Control', 'no-store')
  })

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof DemoError) {
      return reply.code(error.status).send({ error: error.detail } satisfies DemoErrorResponse)
    }
    const status = (error as { statusCode?: number }).statusCode
    if (status && status >= 400 && status < 500) {
      return reply.code(status).send({ error: new DemoError('INVALID_REQUEST').detail } satisfies DemoErrorResponse)
    }
    request.log.error({ err: error }, 'Demo request failed')
    return reply.code(500).send({ error: new DemoError('INTERNAL_ERROR').detail } satisfies DemoErrorResponse)
  })

  app.post('/demo/sessions', async (_request, reply) => {
    return reply.code(201).send({ sessionId: await sessions.create() } satisfies DemoSession)
  })

  app.get('/demo', (request) => sessions.use(requireSessionId(request), getDemoSnapshot))
  app.post('/demo/reset', (request) => sessions.use(requireSessionId(request), resetDemo))

  app.post('/absences', (request) => sessions.use(requireSessionId(request), (database) => {
    const { employeeId } = parse(employeeInput, request.body)
    return registerAbsence(database, employeeId)
  }))

  app.get('/shifts/:shiftId/replacements', (request) => sessions.use(requireSessionId(request), (database) => {
    const { shiftId } = parse(shiftParams, request.params)
    return getReplacementOptions(database, shiftId)
  }))

  app.put('/shifts/:shiftId/assignment', (request) => sessions.use(requireSessionId(request), (database) => {
    const { shiftId } = parse(shiftParams, request.params)
    const { employeeId } = parse(employeeInput, request.body)
    return assignReplacement(database, shiftId, employeeId)
  }))
}
