import type { Kysely, Transaction } from 'kysely'
import type { TimeInterval } from '../../../shared/types/scheduling.ts'
import type { DatabaseSchema } from './database.ts'

const demoDateIso = '2026-12-01'

function demoInterval(start: string, end: string): TimeInterval {
  // Helsinki is at UTC+02:00 on this fixed winter date.
  return {
    startsAt: Date.parse(`${demoDateIso}T${start}:00+02:00`),
    endsAt: Date.parse(`${demoDateIso}T${end}:00+02:00`),
  }
}

export const demoDay: TimeInterval = {
  startsAt: Date.parse(`${demoDateIso}T00:00:00+02:00`),
  endsAt: Date.parse('2026-12-02T00:00:00+02:00'),
}

export const demoDateLabel = new Intl.DateTimeFormat('fi-FI', {
  timeZone: 'Europe/Helsinki',
  day: 'numeric',
  month: 'numeric',
  year: 'numeric',
}).format(demoDay.startsAt)

const demoTables = ['shifts', 'employeeAbsences', 'employeeAvailability', 'customers', 'employees'] as const

export async function seedDemo(db: Kysely<DatabaseSchema>): Promise<void> {
  await db.transaction().execute(async (transaction) => {
    for (const table of demoTables) {
      if (await transaction.selectFrom(table).select('id').limit(1).executeTakeFirst()) {
        throw new Error('Demo seeding requires an empty database.')
      }
    }

    await insertFixtures(transaction)
  })
}

export async function restoreDemoFixtures(transaction: Transaction<DatabaseSchema>): Promise<void> {
  for (const table of demoTables) {
    await transaction.deleteFrom(table).execute()
  }
  await insertFixtures(transaction)
}

async function insertFixtures(transaction: Transaction<DatabaseSchema>): Promise<void> {
  await transaction.insertInto('employees').values([
    { id: 1, name: 'Aino Usvalehto', active: 1 },
    { id: 2, name: 'Oskari Pilvipuro', active: 1 },
    { id: 3, name: 'Linnea Tuuliniitty', active: 1 },
    { id: 4, name: 'Eeli Sadepolku', active: 1 },
    { id: 5, name: 'Veera Havukumpu', active: 0 },
    { id: 6, name: 'Nooa Valosuo', active: 1 },
  ]).execute()

  await transaction.insertInto('customers').values([
    { id: 1, name: 'Pilvisilta Oy', location: 'Sumupihan toimisto' },
    { id: 2, name: 'Usvakaaren Kiinteistöt Oy', location: 'Kastekujan porraskäytävä' },
    { id: 3, name: 'Tuulipuron Studio Oy', location: 'Havupolun työtilat' },
    { id: 4, name: 'Valoniityn Palvelut Oy', location: 'Sadeportin aula' },
  ]).execute()

  await transaction.insertInto('employeeAvailability').values([
    { id: 1, employeeId: 1, ...demoInterval('07:00', '16:00') },
    { id: 2, employeeId: 2, ...demoInterval('07:00', '12:00') },
    { id: 3, employeeId: 3, ...demoInterval('07:00', '12:00') },
    { id: 4, employeeId: 4, ...demoInterval('09:00', '12:00') },
    { id: 5, employeeId: 5, ...demoInterval('07:00', '16:00') },
    { id: 6, employeeId: 6, ...demoInterval('07:00', '16:00') },
  ]).execute()

  await transaction.insertInto('employeeAbsences').values({
    id: 1, employeeId: 6, ...demoDay,
  }).execute()

  await transaction.insertInto('shifts').values([
    { id: 1, customerId: 1, employeeId: 1, ...demoInterval('08:00', '10:00') },
    { id: 2, customerId: 2, employeeId: 1, ...demoInterval('13:00', '15:00') },
    { id: 3, customerId: 3, employeeId: 3, ...demoInterval('08:30', '10:30') },
    { id: 4, customerId: 4, employeeId: 2, ...demoInterval('10:00', '11:00') },
    { id: 5, customerId: 1, employeeId: 3, ...demoInterval('10:30', '11:30') },
    { id: 6, customerId: 2, employeeId: 4, ...demoInterval('10:00', '12:00') },
    { id: 7, customerId: 3, employeeId: null, ...demoInterval('07:00', '08:00') },
    { id: 8, customerId: 4, employeeId: null, ...demoInterval('15:00', '16:00') },
  ]).execute()
}
