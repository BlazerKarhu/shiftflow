import { expect, it } from 'vitest'
import { openDatabase } from '../src/database/database.ts'
import { migrateDatabase } from '../src/database/migrate.ts'
import { demoDateLabel, demoDay, seedDemo } from '../src/database/seed-demo.ts'
import { assignReplacement } from '../src/services/demo-schedule.ts'
import { affectedShifts, getIneligibilityReasons } from '../src/services/scheduling.ts'

it('formats the demo day in Finnish using Helsinki time', () => {
  expect(new Date(demoDay.startsAt).toISOString()).toBe('2026-11-30T22:00:00.000Z')
  expect(new Date(demoDay.endsAt).toISOString()).toBe('2026-12-01T22:00:00.000Z')
  expect(demoDateLabel).toBe('1.12.2026')
})

it('migrates and seeds the two replacement outcomes in an isolated database', async ({ onTestFinished }) => {
  const db = openDatabase(':memory:')
  onTestFinished(() => db.destroy())
  await migrateDatabase(db)
  await migrateDatabase(db)
  await seedDemo(db)
  await expect(seedDemo(db)).rejects.toThrow('Demo seeding requires an empty database')

  const employees = (await db.selectFrom('employees').selectAll().execute())
    .map((employee) => ({ ...employee, active: employee.active === 1 }))
  const customers = await db.selectFrom('customers').selectAll().execute()
  const shifts = await db.selectFrom('shifts').selectAll().orderBy('id').execute()
  const availability = await db.selectFrom('employeeAvailability').selectAll().execute()
  const absences = await db.selectFrom('employeeAbsences').selectAll().execute()
  expect(employees).toHaveLength(6)
  expect(customers).toHaveLength(4)
  expect(shifts).toHaveLength(8)
  expect(shifts.filter((shift) => shift.employeeId === null)).toHaveLength(2)

  const absence = { id: 2, employeeId: 1, ...demoDay }
  const affected = affectedShifts(absence, shifts)
  expect(affected.map((shift) => shift.id)).toEqual([1, 2])
  const eligibleByShift = affected.map((shift) => employees.filter((employee) =>
    getIneligibilityReasons(employee, shift, { availability, absences: [...absences, absence], shifts }).length === 0,
  ).map((employee) => employee.id))
  expect(eligibleByShift).toEqual([[2], []])
})

it('enforces shift foreign keys and valid time ranges in SQLite', async ({ onTestFinished }) => {
  const db = openDatabase(':memory:')
  onTestFinished(() => db.destroy())
  await migrateDatabase(db)
  await seedDemo(db)
  const shift = { id: 9, customerId: 1, employeeId: null, startsAt: 8, endsAt: 10 }
  await expect(db.insertInto('shifts').values({ ...shift, employeeId: 99 }).execute())
    .rejects.toThrow(/foreign key/i)
  await expect(db.insertInto('shifts').values({ ...shift, endsAt: 8 }).execute())
    .rejects.toThrow(/check constraint/i)
})

it('prevents concurrent assignments of one employee to two overlapping shifts', async ({ onTestFinished }) => {
  const db = openDatabase(':memory:')
  onTestFinished(() => db.destroy())
  await migrateDatabase(db)
  await seedDemo(db)
  const openShift = await db.selectFrom('shifts').selectAll().where('id', '=', 7).executeTakeFirstOrThrow()
  await db.insertInto('shifts').values({ ...openShift, id: 9, startsAt: openShift.startsAt + 60_000 }).execute()

  const results = await Promise.allSettled([assignReplacement(db, 7, 2), assignReplacement(db, 9, 2)])
  expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(1)
  expect(results.find(({ status }) => status === 'rejected')).toMatchObject({
    reason: { status: 409, detail: { code: 'EMPLOYEE_INELIGIBLE', reasons: ['overlapping_shift'] } },
  })
  const shifts = await db.selectFrom('shifts').select('employeeId').where('id', 'in', [7, 9]).execute()
  expect(shifts.filter(({ employeeId }) => employeeId === 2)).toHaveLength(1)
})
