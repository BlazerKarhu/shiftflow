import type { DemoErrorResponse } from '../../../shared/types/demo-api.ts'

const errors = {
  INVALID_REQUEST: { status: 400, message: 'Tarkista pyynnön tiedot.' },
  DEMO_SESSION_REQUIRED: { status: 401, message: 'Aloita demoistunto.' },
  DEMO_SESSION_EXPIRED: { status: 401, message: 'Demoistunto on vanhentunut. Aloita uusi istunto.' },
  DEMO_CAPACITY_REACHED: { status: 503, message: 'Demo on täynnä. Yritä myöhemmin uudelleen.' },
  EMPLOYEE_NOT_FOUND: { status: 404, message: 'Työntekijää ei löytynyt.' },
  SHIFT_NOT_FOUND: { status: 404, message: 'Siivousvuoroa ei löytynyt.' },
  SHIFT_ALREADY_ASSIGNED: { status: 409, message: 'Vuoroon on jo nimetty työntekijä.' },
  EMPLOYEE_INELIGIBLE: { status: 409, message: 'Työntekijä ei voi ottaa tätä vuoroa.' },
  INTERNAL_ERROR: { status: 500, message: 'Palvelussa tapahtui virhe. Yritä uudelleen.' },
} as const satisfies Record<DemoErrorResponse['error']['code'], { status: number; message: string }>

export class DemoError extends Error {
  readonly status: number
  readonly detail: DemoErrorResponse['error']

  constructor(code: DemoErrorResponse['error']['code'], reasons?: DemoErrorResponse['error']['reasons']) {
    const { status, message } = errors[code]
    super(message)
    this.status = status
    this.detail = { code, message, ...(reasons && { reasons }) }
  }
}
