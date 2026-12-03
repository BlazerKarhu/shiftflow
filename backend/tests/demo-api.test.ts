import { expect, it, onTestFinished } from 'vitest'
import type {
  AbsenceResult, AssignmentResult, DemoErrorResponse, DemoSession, DemoSnapshot, ReplacementOptions,
} from '../../shared/types/demo-api.ts'
import { createApp } from '../src/app.ts'
import type { DemoSessionOptions } from '../src/services/demo-sessions.ts'

function setup(sessions?: DemoSessionOptions) {
  const app = createApp({ demoSessions: sessions })
  onTestFinished(() => app.close())

  async function createSession() {
    const response = await app.inject({ method: 'POST', url: '/api/demo/sessions' })
    expect(response.statusCode).toBe(201)
    const { sessionId } = response.json<DemoSession>()
    return { 'x-demo-session': sessionId }
  }

  function snapshot(headers: Record<string, string>) {
    return app.inject({ method: 'GET', url: '/api/demo', headers })
  }

  function absence(headers: Record<string, string>, employeeId: number) {
    return app.inject({ method: 'POST', url: '/api/absences', headers, payload: { employeeId } })
  }

  function assign(headers: Record<string, string>, shiftId: number, employeeId: number) {
    return app.inject({ method: 'PUT', url: `/api/shifts/${shiftId}/assignment`, headers, payload: { employeeId } })
  }

  function options(headers: Record<string, string>, shiftId: number) {
    return app.inject({ method: 'GET', url: `/api/shifts/${shiftId}/replacements`, headers })
  }

  return { app, createSession, snapshot, absence, assign, options }
}

it('releases affected shifts and assigns an eligible replacement with an adjacent shift', async () => {
  const api = setup()
  const headers = await api.createSession()
  const initial = await api.snapshot(headers)
  expect(initial.statusCode).toBe(200)
  expect(initial.headers['cache-control']).toBe('no-store')
  expect(initial.json<DemoSnapshot>()).toMatchObject({
    date: '1.12.2026',
    timeZone: 'Europe/Helsinki',
    summary: { total: 8, staffed: 6, unstaffed: 2, absent: 1 },
  })
  expect(initial.json<DemoSnapshot>().employees.find(({ id }) => id === 4)?.availability).toEqual([
    { startsAt: Date.parse('2026-12-01T07:00:00Z'), endsAt: Date.parse('2026-12-01T10:00:00Z') },
  ])

  const absence = await api.absence(headers, 1)
  expect(absence.statusCode).toBe(200)
  expect(absence.json<AbsenceResult>().releasedShiftIds).toEqual([1, 2])
  const retry = await api.absence(headers, 1)
  expect(retry.statusCode).toBe(200)
  expect(retry.json<AbsenceResult>()).toEqual({ absence: absence.json<AbsenceResult>().absence, releasedShiftIds: [] })

  const replacement = await api.assign(headers, 1, 2)
  expect(replacement.statusCode).toBe(200)
  expect(replacement.json<AssignmentResult>().shift).toMatchObject({ id: 1, employeeId: 2 })

  const updated = (await api.snapshot(headers)).json<DemoSnapshot>()
  expect(updated.summary).toEqual({ total: 8, staffed: 5, unstaffed: 3, absent: 2 })
  expect(updated.employees.find(({ id }) => id === 1)?.absent).toBe(true)
  expect(updated.shifts.find(({ id }) => id === 2)?.employeeId).toBeNull()
})

it('shows eligibility reasons and rejects every ineligible assignment', async () => {
  const api = setup()
  const headers = await api.createSession()
  await api.absence(headers, 1)
  const response = await api.options(headers, 1)
  expect(response.statusCode).toBe(200)
  const { candidates } = response.json<ReplacementOptions>()
  expect(candidates.filter(({ eligible }) => eligible).map(({ id }) => id)).toEqual([2])

  for (const [employeeId, reason] of [[1, 'absent'], [3, 'overlapping_shift'], [4, 'insufficient_availability'], [5, 'inactive'], [6, 'absent']] as const) {
    expect(candidates.find(({ id }) => id === employeeId)).toMatchObject({
      eligible: false, reasons: expect.arrayContaining([reason]),
    })
    const assignment = await api.assign(headers, 1, employeeId)
    expect(assignment.statusCode).toBe(409)
    expect(assignment.json<DemoErrorResponse>().error).toMatchObject({
      code: 'EMPLOYEE_INELIGIBLE', reasons: expect.arrayContaining([reason]),
    })
  }
})

it('leaves a shift visibly unstaffed when no candidate can cover it', async () => {
  const api = setup()
  const headers = await api.createSession()
  await api.absence(headers, 1)
  const response = await api.options(headers, 2)
  expect(response.statusCode).toBe(200)
  expect(response.json<ReplacementOptions>().candidates.every(({ eligible }) => !eligible)).toBe(true)
  expect((await api.snapshot(headers)).json<DemoSnapshot>().shifts.find(({ id }) => id === 2)?.employeeId).toBeNull()
})

it('accepts only one of two concurrent claims on the same shift', async () => {
  const api = setup()
  const headers = await api.createSession()
  // Both employees can take the initially open shift immediately before Aino's shift.
  const results = await Promise.all([api.assign(headers, 7, 1), api.assign(headers, 7, 2)])
  expect(results.map(({ statusCode }) => statusCode).sort()).toEqual([200, 409])
  const rejected = results.find(({ statusCode }) => statusCode === 409)
  expect(rejected?.json<DemoErrorResponse>().error.code).toBe('SHIFT_ALREADY_ASSIGNED')
  const assigned = results.find(({ statusCode }) => statusCode === 200)?.json<AssignmentResult>().shift
  expect((await api.snapshot(headers)).json<DemoSnapshot>().shifts.find(({ id }) => id === 7)?.employeeId)
    .toBe(assigned?.employeeId)
})

it('validates input and returns machine-readable errors for unknown records', async () => {
  const api = setup()
  const headers = await api.createSession()
  const cases = [
    { response: await api.absence(headers, -1), status: 400, code: 'INVALID_REQUEST' },
    { response: await api.options(headers, 1.5), status: 400, code: 'INVALID_REQUEST' },
    { response: await api.assign(headers, 7, 99), status: 404, code: 'EMPLOYEE_NOT_FOUND' },
    { response: await api.options(headers, 99), status: 404, code: 'SHIFT_NOT_FOUND' },
    {
      response: await api.app.inject({
        method: 'POST', url: '/api/absences', headers: { ...headers, 'content-type': 'application/json' }, payload: '{',
      }),
      status: 400,
      code: 'INVALID_REQUEST',
    },
  ]
  for (const { response, status, code } of cases) {
    expect(response.statusCode).toBe(status)
    expect(response.json<DemoErrorResponse>().error.code).toBe(code)
  }
})

it('isolates two sessions and restores only the reset session', async () => {
  const api = setup()
  const first = await api.createSession()
  const second = await api.createSession()
  expect(first).not.toEqual(second)
  const baseline = (await api.snapshot(first)).json<DemoSnapshot>()

  await api.absence(first, 1)
  await api.assign(first, 1, 2)
  expect((await api.snapshot(second)).json<DemoSnapshot>()).toEqual(baseline)
  await api.assign(second, 7, 2)
  const secondUpdated = (await api.snapshot(second)).json<DemoSnapshot>()
  expect(secondUpdated.summary.staffed).toBe(7)

  const reset = await api.app.inject({ method: 'POST', url: '/api/demo/reset', headers: first })
  expect(reset.statusCode).toBe(200)
  expect(reset.json<DemoSnapshot>()).toEqual(baseline)
  expect((await api.snapshot(first)).json<DemoSnapshot>()).toEqual(baseline)
  expect((await api.snapshot(second)).json<DemoSnapshot>()).toEqual(secondUpdated)
})

it('bounds sessions and reclaims capacity after an idle timeout', async () => {
  let time = 0
  const api = setup({ maxSessions: 1, idleTimeoutMs: 100, now: () => time })
  const missing = await api.snapshot({})
  expect(missing.statusCode).toBe(401)
  expect(missing.json<DemoErrorResponse>().error.code).toBe('DEMO_SESSION_REQUIRED')

  const first = await api.createSession()
  const capacity = await api.app.inject({ method: 'POST', url: '/api/demo/sessions' })
  expect(capacity.statusCode).toBe(503)
  expect(capacity.json<DemoErrorResponse>().error.code).toBe('DEMO_CAPACITY_REACHED')

  time = 70
  expect((await api.snapshot(first)).statusCode).toBe(200)
  time = 170
  const second = await api.createSession()
  expect((await api.snapshot(second)).statusCode).toBe(200)
  const expired = await api.snapshot(first)
  expect(expired.statusCode).toBe(401)
  expect(expired.json<DemoErrorResponse>().error.code).toBe('DEMO_SESSION_EXPIRED')
})
