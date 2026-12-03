import type {
  Employee, EmployeeAbsence, EmployeeAvailability, IneligibilityReason, Shift, TimeInterval,
} from '../../../shared/types/scheduling.ts'

export function overlaps(first: TimeInterval, second: TimeInterval): boolean {
  return first.startsAt < second.endsAt && second.startsAt < first.endsAt
}

export function affectedShifts(absence: Pick<EmployeeAbsence, 'employeeId' | 'startsAt' | 'endsAt'>, shifts: readonly Shift[]): Shift[] {
  return shifts.filter((shift) => shift.employeeId === absence.employeeId && overlaps(shift, absence))
}

export function coversShift(shift: TimeInterval, availability: readonly TimeInterval[]): boolean {
  const sorted = availability.toSorted((first, second) => first.startsAt - second.startsAt)
  let coveredUntil = shift.startsAt

  for (const window of sorted) {
    if (window.startsAt > coveredUntil) return false
    coveredUntil = Math.max(coveredUntil, window.endsAt)
    if (coveredUntil >= shift.endsAt) return true
  }

  return false
}

interface Schedule {
  availability: readonly EmployeeAvailability[]
  absences: readonly EmployeeAbsence[]
  shifts: readonly Shift[]
}

export function getIneligibilityReasons(employee: Employee, shift: Shift, schedule: Schedule): IneligibilityReason[] {
  const reasons: IneligibilityReason[] = []
  if (!employee.active) reasons.push('inactive')
  if (schedule.absences.some((absence) => absence.employeeId === employee.id && overlaps(absence, shift))) {
    reasons.push('absent')
  }
  if (!coversShift(shift, schedule.availability.filter((window) => window.employeeId === employee.id))) {
    reasons.push('insufficient_availability')
  }
  if (schedule.shifts.some((other) => other.id !== shift.id && other.employeeId === employee.id && overlaps(other, shift))) {
    reasons.push('overlapping_shift')
  }
  return reasons
}
