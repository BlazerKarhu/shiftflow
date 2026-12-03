import { describe, expect, it } from 'vitest'
import type { Employee, Shift } from '../../shared/types/scheduling.ts'
import { affectedShifts, coversShift, getIneligibilityReasons } from '../src/services/scheduling.ts'

const employee: Employee = { id: 1, name: 'Test employee', active: true }
const shift: Shift = { id: 1, customerId: 1, employeeId: null, startsAt: 8, endsAt: 10 }
const schedule = {
  availability: [{ id: 1, employeeId: 1, startsAt: 7, endsAt: 11 }],
  absences: [],
  shifts: [],
}

describe('replacement eligibility', () => {
  it('accepts a fully available employee with adjacent assignments and absences', () => {
    expect(getIneligibilityReasons(employee, shift, {
      ...schedule,
      absences: [{ id: 1, employeeId: 1, startsAt: 7, endsAt: 8 }],
      shifts: [{ ...shift, id: 2, employeeId: 1, startsAt: 10, endsAt: 11 }],
    })).toEqual([])
  })

  it('reports each applicable reason and only uses the candidate’s records', () => {
    expect(getIneligibilityReasons({ ...employee, active: false }, shift, {
      availability: [{ ...schedule.availability[0], employeeId: 2 }],
      absences: [{ id: 1, employeeId: 1, startsAt: 9, endsAt: 10 }],
      shifts: [{ ...shift, id: 2, employeeId: 1, startsAt: 9, endsAt: 11 }],
    })).toEqual(['inactive', 'absent', 'insufficient_availability', 'overlapping_shift'])

    expect(getIneligibilityReasons(employee, shift, {
      ...schedule,
      absences: [{ id: 1, employeeId: 2, startsAt: 8, endsAt: 10 }],
      shifts: [{ ...shift, id: 2, employeeId: 2 }, { ...shift, employeeId: 1 }],
    })).toEqual([])
  })

  it('accepts continuous availability across windows and rejects gaps or partial coverage', () => {
    expect(coversShift(shift, [{ startsAt: 9, endsAt: 10 }, { startsAt: 8, endsAt: 9 }])).toBe(true)
    expect(coversShift(shift, [{ startsAt: 8, endsAt: 9 }, { startsAt: 9.5, endsAt: 11 }])).toBe(false)
    expect(coversShift(shift, [{ startsAt: 7, endsAt: 9 }])).toBe(false)
    expect(coversShift(shift, [{ startsAt: 9, endsAt: 11 }])).toBe(false)
  })
})

it('selects only the absent employee’s overlapping assignments for release', () => {
  const assigned = { ...shift, employeeId: 1 }
  const absence = { employeeId: 1, startsAt: 8, endsAt: 10 }
  expect(affectedShifts(absence, [
    assigned,
    { ...assigned, id: 2, startsAt: 10, endsAt: 12 },
    { ...assigned, id: 3, employeeId: 2 },
    { ...assigned, id: 4, employeeId: null },
  ])).toEqual([assigned])
})
