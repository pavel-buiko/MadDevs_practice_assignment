export const WORK_START = 9 * 60
export const WORK_END = 18 * 60
export const MIN_DURATION = 30
export const MAX_DURATION = 120

export interface BookingInput {
  date: string
  start: string
  end: string
  title?: string
}

export interface Booking extends BookingInput {
  id: string
}

export interface BookingFieldError {
  field: 'date' | 'start' | 'end' | 'interval'
  code: 'invalid_date' | 'invalid_time' | 'outside_working_hours' |
    'invalid_order' | 'invalid_duration' | 'start_in_past'
}

export type BookingValidationResult =
  | { kind: 'valid' }
  | { kind: 'invalid'; errors: BookingFieldError[] }
  | { kind: 'conflict'; bookingIds: string[] }

function parseDate(value: string): number | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined
  const year = Number(value.slice(0, 4))
  const month = Number(value.slice(5, 7))
  const day = Number(value.slice(8, 10))
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  const maxDay = days[month - 1]
  if (year < 1 || maxDay === undefined || day < 1 || day > maxDay) return undefined
  return year * 10000 + month * 100 + day
}

function parseTime(value: string): number | undefined {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return undefined
  return Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5))
}

export function isBookingDate(value: string): boolean {
  return parseDate(value) !== undefined
}

/** Local calendar time, no slot step. `now` is required and never read internally. */
export function validateBookingFields(input: BookingInput, now: Date): BookingFieldError[] {
  if (!Number.isFinite(now.getTime())) throw new RangeError('now must be a valid Date')

  const errors: BookingFieldError[] = []
  const date = parseDate(input.date)
  const start = parseTime(input.start)
  const end = parseTime(input.end)

  if (date === undefined) errors.push({ field: 'date', code: 'invalid_date' })
  if (start === undefined) errors.push({ field: 'start', code: 'invalid_time' })
  if (end === undefined) errors.push({ field: 'end', code: 'invalid_time' })

  for (const [field, minutes] of [['start', start], ['end', end]] as const) {
    if (minutes !== undefined && (minutes < WORK_START || minutes > WORK_END)) {
      errors.push({ field, code: 'outside_working_hours' })
    }
  }

  if (start !== undefined && end !== undefined) {
    if (start >= end) {
      errors.push({ field: 'interval', code: 'invalid_order' })
    } else if (end - start < MIN_DURATION || end - start > MAX_DURATION) {
      errors.push({ field: 'interval', code: 'invalid_duration' })
    }
  }

  if (date !== undefined) {
    const today = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate()
    const currentMinutes = now.getHours() * 60 + now.getMinutes() +
      now.getSeconds() / 60 + now.getMilliseconds() / 60000
    if (date < today || (date === today && start !== undefined && start < currentMinutes)) {
      errors.push({ field: 'start', code: 'start_in_past' })
    }
  }

  return errors
}

/** Existing bookings are assumed to satisfy the persisted Booking contract. */
export function validateBooking(
  input: BookingInput,
  bookings: readonly Booking[],
  now: Date,
  editingId?: string,
): BookingValidationResult {
  const errors = validateBookingFields(input, now)
  if (errors.length > 0) return { kind: 'invalid', errors }

  // Strict HH:mm strings sort chronologically. Intervals are half-open [start, end).
  const bookingIds = bookings.filter((booking) =>
    booking.id !== editingId && booking.date === input.date &&
    input.start < booking.end && booking.start < input.end,
  ).map((booking) => booking.id)

  return bookingIds.length > 0 ? { kind: 'conflict', bookingIds } : { kind: 'valid' }
}
