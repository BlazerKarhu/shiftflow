// All start and end values are UTC Unix timestamps in milliseconds.
export interface TimeInterval {
  startsAt: number
  endsAt: number
}

export interface Employee {
  id: number
  name: string
  active: boolean
}

export interface Customer {
  id: number
  name: string
  location: string
}

export interface EmployeeAvailability extends TimeInterval {
  id: number
  employeeId: number
}

export interface EmployeeAbsence extends TimeInterval {
  id: number
  employeeId: number
}

export interface Shift extends TimeInterval {
  id: number
  customerId: number
  employeeId: number | null
}

export type IneligibilityReason = 'inactive' | 'absent' | 'insufficient_availability' | 'overlapping_shift'
