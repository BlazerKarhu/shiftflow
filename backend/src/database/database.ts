import Database from 'better-sqlite3'
import { Kysely, SqliteDialect } from 'kysely'
import type { Generated } from 'kysely'
import type { Customer, Employee, EmployeeAbsence, EmployeeAvailability, Shift } from '../../../shared/types/scheduling.ts'

export interface DatabaseSchema {
  employees: Omit<Employee, 'active'> & { active: 0 | 1 }
  customers: Customer
  employeeAvailability: EmployeeAvailability
  employeeAbsences: Omit<EmployeeAbsence, 'id'> & { id: Generated<number> }
  shifts: Shift
}

export function openDatabase(filename: string): Kysely<DatabaseSchema> {
  const database = new Database(filename)
  database.pragma('foreign_keys = ON')
  return new Kysely<DatabaseSchema>({
    dialect: new SqliteDialect({ database }),
  })
}
