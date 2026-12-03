import type {
  AbsenceResult, AssignmentResult, DemoErrorResponse, DemoSession, DemoSnapshot, ReplacementOptions,
} from '../../../shared/types/demo-api.ts'

const storageKey = 'shiftflow-demo-session'
const requestTimeout = 8_000
const startupTimeout = 75_000

export class DemoRequestError extends Error {
  readonly code: DemoErrorResponse['error']['code'] | undefined

  constructor(message: string, code?: DemoErrorResponse['error']['code']) {
    super(message)
    this.code = code
  }
}

export function isExpiredSession(error: unknown): boolean {
  return error instanceof DemoRequestError &&
    (error.code === 'DEMO_SESSION_EXPIRED' || error.code === 'DEMO_SESSION_REQUIRED')
}

export function describeRequestError(error: unknown): string {
  return error instanceof DemoRequestError ? error.message : 'Toiminto epäonnistui. Yritä uudelleen.'
}

async function request<T>(
  path: string, method: string, sessionId?: string, employeeId?: number, timeout = requestTimeout,
): Promise<T> {
  const headers: Record<string, string> = {}
  if (sessionId) headers['X-Demo-Session'] = sessionId
  if (employeeId !== undefined) headers['Content-Type'] = 'application/json'

  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: employeeId === undefined ? undefined : JSON.stringify({ employeeId }),
      cache: 'no-store',
      signal: AbortSignal.timeout(timeout),
    })
  } catch {
    throw new DemoRequestError('Palvelimeen ei saatu yhteyttä. Yritä uudelleen.')
  }

  if (!response.ok) {
    const body: DemoErrorResponse | undefined = await response.json().catch(() => undefined)
    throw new DemoRequestError(body?.error?.message ?? 'Palvelussa tapahtui virhe. Yritä uudelleen.', body?.error?.code)
  }

  return response.json()
}

export function createDemoClient() {
  let sessionId: string | undefined
  try {
    sessionId = globalThis.sessionStorage.getItem(storageKey) ?? undefined
  } catch {
    // The active tab can still use the in-memory token when storage is disabled.
  }

  function remember(id?: string) {
    sessionId = id
    try {
      if (id) globalThis.sessionStorage.setItem(storageKey, id)
      else globalThis.sessionStorage.removeItem(storageKey)
    } catch {
      // Storage is optional for the current page.
    }
  }

  return {
    async snapshot(starting = false) {
      const timeout = starting ? startupTimeout : requestTimeout
      if (!sessionId) {
        const session = await request<DemoSession>('/demo/sessions', 'POST', undefined, undefined, timeout)
        remember(session.sessionId)
        return request<DemoSnapshot>('/demo', 'GET', sessionId)
      }
      return request<DemoSnapshot>('/demo', 'GET', sessionId, undefined, timeout)
    },
    discardSession: () => remember(),
    replacements: (shiftId: number) => request<ReplacementOptions>(`/shifts/${shiftId}/replacements`, 'GET', sessionId),
    registerAbsence: (employeeId: number) => request<AbsenceResult>('/absences', 'POST', sessionId, employeeId),
    assign: (shiftId: number, employeeId: number) => request<AssignmentResult>(`/shifts/${shiftId}/assignment`, 'PUT', sessionId, employeeId),
    reset: () => request<DemoSnapshot>('/demo/reset', 'POST', sessionId),
  }
}
