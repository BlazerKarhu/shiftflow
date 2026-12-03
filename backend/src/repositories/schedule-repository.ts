import type { Kysely } from 'kysely'
import type { EmployeeAbsence, Shift, TimeInterval } from '../../../shared/types/scheduling.ts'
import type { DatabaseSchema } from '../database/database.ts'

export function createScheduleRepository(db: Kysely<DatabaseSchema>) {
  return {
    async listEmployees() {
      const rows = await db.selectFrom('employees').selectAll().orderBy('name').execute()
      return rows.map((row) => ({ ...row, active: row.active === 1 }))
    },
    listCustomers() {
      return db.selectFrom('customers').selectAll().execute()
    },
    listAvailability(window: TimeInterval) {
      return db.selectFrom('employeeAvailability').selectAll()
        .where('startsAt', '<', window.endsAt).where('endsAt', '>', window.startsAt)
        .orderBy('startsAt').execute()
    },
    listAbsences(window: TimeInterval) {
      return db.selectFrom('employeeAbsences').selectAll()
        .where('startsAt', '<', window.endsAt).where('endsAt', '>', window.startsAt).execute()
    },
    listShifts(window: TimeInterval) {
      return db.selectFrom('shifts').selectAll()
        .where('startsAt', '<', window.endsAt).where('endsAt', '>', window.startsAt)
        .orderBy('startsAt').orderBy('id').execute()
    },
    findShift(id: number) {
      return db.selectFrom('shifts').selectAll().where('id', '=', id).executeTakeFirst()
    },
    recordAbsence(absence: Omit<EmployeeAbsence, 'id'>) {
      return db.insertInto('employeeAbsences').values(absence).returningAll().executeTakeFirstOrThrow()
    },
    async releaseShifts(shifts: readonly Shift[]) {
      if (shifts.length === 0) return
      await db.updateTable('shifts').set({ employeeId: null })
        .where('id', 'in', shifts.map((shift) => shift.id)).execute()
    },
    assignShift(shiftId: number, employeeId: number) {
      return db.updateTable('shifts').set({ employeeId })
        .where('id', '=', shiftId).where('employeeId', 'is', null).returningAll().executeTakeFirst()
    },
  }
}
