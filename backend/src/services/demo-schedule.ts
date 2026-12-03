import type { Kysely } from 'kysely'
import type { AbsenceResult, AssignmentResult, DemoSnapshot, ReplacementOptions } from '../../../shared/types/demo-api.ts'
import type { Shift } from '../../../shared/types/scheduling.ts'
import type { DatabaseSchema } from '../database/database.ts'
import { demoDateLabel, demoDay, restoreDemoFixtures } from '../database/seed-demo.ts'
import { createScheduleRepository } from '../repositories/schedule-repository.ts'
import { DemoError } from './demo-error.ts'
import { affectedShifts, getIneligibilityReasons } from './scheduling.ts'

type ScheduleRepository = ReturnType<typeof createScheduleRepository>

async function readSnapshot(repository: ScheduleRepository): Promise<DemoSnapshot> {
  const employees = await repository.listEmployees()
  const customers = await repository.listCustomers()
  const shifts = await repository.listShifts(demoDay)
  const absences = await repository.listAbsences(demoDay)
  const availability = await repository.listAvailability(demoDay)
  const absentEmployeeIds = new Set(absences.map((absence) => absence.employeeId))
  const staffed = shifts.filter((shift) => shift.employeeId !== null).length
  const customersById = new Map(customers.map((customer) => [customer.id, customer]))

  return {
    date: demoDateLabel,
    timeZone: 'Europe/Helsinki',
    summary: { total: shifts.length, staffed, unstaffed: shifts.length - staffed, absent: absentEmployeeIds.size },
    employees: employees.map((employee) => ({
      ...employee,
      absent: absentEmployeeIds.has(employee.id),
      availability: availability.filter(({ employeeId }) => employeeId === employee.id)
        .map(({ startsAt, endsAt }) => ({
          startsAt: Math.max(startsAt, demoDay.startsAt),
          endsAt: Math.min(endsAt, demoDay.endsAt),
        })),
    })),
    shifts: shifts.map((shift) => {
      const customer = customersById.get(shift.customerId)
      if (!customer) throw new Error('Shift customer missing')
      return { ...shift, customer }
    }),
  }
}

async function readSchedule(repository: ScheduleRepository, shift: Shift) {
  return {
    availability: await repository.listAvailability(shift),
    absences: await repository.listAbsences(shift),
    shifts: await repository.listShifts(shift),
  }
}

async function requireShift(repository: ScheduleRepository, shiftId: number) {
  const shift = await repository.findShift(shiftId)
  if (!shift) throw new DemoError('SHIFT_NOT_FOUND')
  if (shift.employeeId !== null) throw new DemoError('SHIFT_ALREADY_ASSIGNED')
  return shift
}

export function getDemoSnapshot(db: Kysely<DatabaseSchema>): Promise<DemoSnapshot> {
  return db.transaction().execute((transaction) => readSnapshot(createScheduleRepository(transaction)))
}

export function resetDemo(db: Kysely<DatabaseSchema>): Promise<DemoSnapshot> {
  return db.transaction().execute(async (transaction) => {
    await restoreDemoFixtures(transaction)
    return readSnapshot(createScheduleRepository(transaction))
  })
}

export function registerAbsence(db: Kysely<DatabaseSchema>, employeeId: number): Promise<AbsenceResult> {
  return db.transaction().execute(async (transaction) => {
    const repository = createScheduleRepository(transaction)
    const employees = await repository.listEmployees()
    if (!employees.some((employee) => employee.id === employeeId)) throw new DemoError('EMPLOYEE_NOT_FOUND')

    const absences = await repository.listAbsences(demoDay)
    const existing = absences.find((absence) => absence.employeeId === employeeId)
    if (existing) return { absence: existing, releasedShiftIds: [] }

    const shifts = affectedShifts({ employeeId, ...demoDay }, await repository.listShifts(demoDay))
    const absence = await repository.recordAbsence({ employeeId, ...demoDay })
    await repository.releaseShifts(shifts)
    return { absence, releasedShiftIds: shifts.map((shift) => shift.id) }
  })
}

export function getReplacementOptions(db: Kysely<DatabaseSchema>, shiftId: number): Promise<ReplacementOptions> {
  return db.transaction().execute(async (transaction) => {
    const repository = createScheduleRepository(transaction)
    const shift = await requireShift(repository, shiftId)
    const schedule = await readSchedule(repository, shift)
    const employees = await repository.listEmployees()
    return {
      shiftId,
      candidates: employees.map((employee) => {
        const reasons = getIneligibilityReasons(employee, shift, schedule)
        return { ...employee, eligible: reasons.length === 0, reasons }
      }),
    }
  })
}

export function assignReplacement(db: Kysely<DatabaseSchema>, shiftId: number, employeeId: number): Promise<AssignmentResult> {
  // Each demo database has one connection, so eligibility reads and writes serialize.
  return db.transaction().execute(async (transaction) => {
    const repository = createScheduleRepository(transaction)
    const shift = await requireShift(repository, shiftId)
    const employee = (await repository.listEmployees()).find((candidate) => candidate.id === employeeId)
    if (!employee) throw new DemoError('EMPLOYEE_NOT_FOUND')

    const reasons = getIneligibilityReasons(employee, shift, await readSchedule(repository, shift))
    if (reasons.length > 0) throw new DemoError('EMPLOYEE_INELIGIBLE', reasons)
    const assignment = await repository.assignShift(shiftId, employeeId)
    if (!assignment) throw new DemoError('SHIFT_ALREADY_ASSIGNED')
    return { shift: assignment }
  })
}
