import type { Customer, Employee, EmployeeAbsence, IneligibilityReason, Shift, TimeInterval } from './scheduling.ts'

export interface DemoSession {
  sessionId: string
}

export interface DemoSnapshot {
  date: string
  timeZone: string
  summary: { total: number; staffed: number; unstaffed: number; absent: number }
  employees: (Employee & { absent: boolean; availability: TimeInterval[] })[]
  shifts: (Shift & { customer: Customer })[]
}

export interface ReplacementOptions {
  shiftId: number
  candidates: (Employee & { eligible: boolean; reasons: IneligibilityReason[] })[]
}

export interface AbsenceResult {
  absence: EmployeeAbsence
  releasedShiftIds: number[]
}

export interface AssignmentResult {
  shift: Shift
}

export type DemoErrorCode =
  | 'INVALID_REQUEST'
  | 'DEMO_SESSION_REQUIRED'
  | 'DEMO_SESSION_EXPIRED'
  | 'DEMO_CAPACITY_REACHED'
  | 'EMPLOYEE_NOT_FOUND'
  | 'SHIFT_NOT_FOUND'
  | 'SHIFT_ALREADY_ASSIGNED'
  | 'EMPLOYEE_INELIGIBLE'
  | 'INTERNAL_ERROR'

export interface DemoErrorResponse {
  error: {
    code: DemoErrorCode
    message: string
    reasons?: IneligibilityReason[]
  }
}
