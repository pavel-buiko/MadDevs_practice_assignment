import { isBookingDate, validateBooking } from '../features/bookings/domain'
import type { Booking, BookingFieldError, BookingInput } from '../features/bookings/domain'

export type BookingError =
  | { code: 'invalid_data'; errors?: BookingFieldError[] }
  | { code: 'not_found' }
  | { code: 'conflict'; bookingIds: string[] }

type Result<T> = { ok: true; data: T } |
  { ok: false; status: 400 | 404 | 409; error: BookingError }

function invalid(): Result<never> {
  return { ok: false, status: 400, error: { code: 'invalid_data' } }
}

function isInput(value: unknown): value is BookingInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  return typeof record.date === 'string' && typeof record.start === 'string' &&
    typeof record.end === 'string' && (record.title === undefined || typeof record.title === 'string') &&
    Object.keys(record).every((key) => ['date', 'start', 'end', 'title'].includes(key))
}

/** Each instance owns its data and clock. No awaits inside validation + write. */
export function createBookingStore(seed: readonly Booking[] = [], clock: () => Date = () => new Date()) {
  const bookings = new Map(seed.map((booking) => [booking.id, { ...booking }]))
  let sequence = 0

  function save(input: BookingInput, id?: string): Result<Booking> {
    const validation = validateBooking(input, [...bookings.values()], clock(), id)
    if (validation.kind === 'invalid') {
      return { ok: false, status: 400, error: { code: 'invalid_data', errors: validation.errors } }
    }
    if (validation.kind === 'conflict') {
      return { ok: false, status: 409, error: { code: 'conflict', bookingIds: validation.bookingIds } }
    }
    if (id === undefined) {
      do { id = `booking-${++sequence}` } while (bookings.has(id))
    }
    const booking = { ...input, id }
    bookings.set(id, booking)
    return { ok: true, data: { ...booking } }
  }

  return {
    list(date: string): Result<Booking[]> {
      if (!isBookingDate(date)) return invalid()
      return { ok: true, data: [...bookings.values()].filter((booking) => booking.date === date)
        .sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id))
        .map((booking) => ({ ...booking })) }
    },
    create(input: unknown): Result<Booking> {
      return isInput(input) ? save(input) : invalid()
    },
    update(id: string, changes: unknown): Result<Booking> {
      const current = bookings.get(id)
      if (!current) return { ok: false, status: 404, error: { code: 'not_found' } }
      if (typeof changes !== 'object' || changes === null || Array.isArray(changes)) return invalid()
      const { id: _id, ...input } = current
      void _id
      const merged: unknown = { ...input, ...changes }
      return isInput(merged) ? save(merged, id) : invalid()
    },
    delete(id: string): Result<void> {
      if (!bookings.delete(id)) return { ok: false, status: 404, error: { code: 'not_found' } }
      return { ok: true, data: undefined }
    },
  }
}

export function createDemoBookings(now: Date): Booking[] {
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  const date = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`
  return [
    { id: 'demo-1', date, start: '10:00', end: '11:00', title: 'Планирование' },
    { id: 'demo-2', date, start: '14:00', end: '14:45', title: 'Обсуждение проекта' },
  ]
}
