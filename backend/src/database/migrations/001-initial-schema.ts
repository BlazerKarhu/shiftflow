import { sql } from 'kysely'
import type { Kysely } from 'kysely'

export async function up({ schema }: Kysely<unknown>): Promise<void> {
  await schema.createTable('employees')
    .addColumn('id', 'integer', (column) => column.primaryKey())
    .addColumn('name', 'text', (column) => column.notNull())
    .addColumn('active', 'integer', (column) => column.notNull())
    .addCheckConstraint('employee_active_boolean', sql`active in (0, 1)`)
    .modifyEnd(sql`strict`)
    .execute()

  await schema.createTable('customers')
    .addColumn('id', 'integer', (column) => column.primaryKey())
    .addColumn('name', 'text', (column) => column.notNull())
    .addColumn('location', 'text', (column) => column.notNull())
    .modifyEnd(sql`strict`)
    .execute()

  for (const table of ['employeeAvailability', 'employeeAbsences']) {
    await schema.createTable(table)
      .addColumn('id', 'integer', (column) => column.primaryKey())
      .addColumn('employeeId', 'integer', (column) => column.notNull().references('employees.id'))
      .addColumn('startsAt', 'integer', (column) => column.notNull())
      .addColumn('endsAt', 'integer', (column) => column.notNull())
      .addCheckConstraint('valid_interval', sql`"startsAt" < "endsAt"`)
      .modifyEnd(sql`strict`)
      .execute()

    await schema.createIndex(`${table}_employee_start`)
      .on(table).columns(['employeeId', 'startsAt']).execute()
  }

  await schema.createTable('shifts')
    .addColumn('id', 'integer', (column) => column.primaryKey())
    .addColumn('customerId', 'integer', (column) => column.notNull().references('customers.id'))
    .addColumn('employeeId', 'integer', (column) => column.references('employees.id'))
    .addColumn('startsAt', 'integer', (column) => column.notNull())
    .addColumn('endsAt', 'integer', (column) => column.notNull())
    .addCheckConstraint('valid_interval', sql`"startsAt" < "endsAt"`)
    .modifyEnd(sql`strict`)
    .execute()

  await schema.createIndex('shifts_start').on('shifts').column('startsAt').execute()
  await schema.createIndex('shifts_employee_start').on('shifts').columns(['employeeId', 'startsAt']).execute()
  await schema.createIndex('shifts_customer').on('shifts').column('customerId').execute()
}

export async function down({ schema }: Kysely<unknown>): Promise<void> {
  for (const table of ['shifts', 'employeeAbsences', 'employeeAvailability', 'customers', 'employees']) {
    await schema.dropTable(table).execute()
  }
}
