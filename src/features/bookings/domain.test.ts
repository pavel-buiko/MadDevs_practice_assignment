// @vitest-environment node
import { describe, expect, test } from 'vitest'
import { validateBooking, validateBookingFields } from './domain'
import type { Booking, BookingInput } from './domain'

// Numeric constructor uses local calendar time in any machine timezone.
const now = new Date(2030, 5, 10, 10, 0, 0, 0)
const input: BookingInput = { date: '2030-06-11', start: '10:00', end: '11:00' }
const existing: Booking = { ...input, id: 'existing' }

describe('working hours and duration', () => {
  test.each([
    ['09:00', '09:30'],
    ['17:30', '18:00'],
    ['09:00', '11:00'],
    ['16:00', '18:00'],
    ['09:07', '09:37'],
    ['10:13', '12:13'],
  ])('accepts %s–%s without a slot step', (start, end) => {
    expect(validateBooking({ ...input, start, end }, [], now)).toEqual({ kind: 'valid' })
  })

  test.each([
    ['08:59', '09:30', 'start'],
    ['17:30', '18:01', 'end'],
    ['18:01', '18:31', 'start'],
    ['08:00', '08:30', 'end'],
  ])('rejects %s–%s outside working hours', (start, end, field) => {
    expect(validateBookingFields({ ...input, start, end }, now)).toContainEqual({
      field, code: 'outside_working_hours',
    })
  })

  test.each([
    ['10:00', '10:29', 'invalid_duration'],
    ['10:00', '12:01', 'invalid_duration'],
    ['10:00', '10:00', 'invalid_order'],
    ['11:00', '10:00', 'invalid_order'],
  ])('rejects %s–%s with %s', (start, end, code) => {
    expect(validateBookingFields({ ...input, start, end }, now)).toEqual([
      { field: 'interval', code },
    ])
  })
})

describe('conflicts', () => {
  test.each([['09:30', '10:00'], ['11:00', '11:30']])(
    'allows touching boundaries %s–%s', (start, end) => {
      expect(validateBooking({ ...input, start, end }, [existing], now)).toEqual({ kind: 'valid' })
    },
  )

  test.each([
    ['09:45', '10:15'], ['10:45', '11:15'], ['10:00', '11:00'],
    ['10:15', '10:45'], ['09:30', '11:30'],
  ])('reports overlapping interval %s–%s as a conflict', (start, end) => {
    expect(validateBooking({ ...input, start, end }, [existing], now)).toEqual({
      kind: 'conflict', bookingIds: ['existing'],
    })
  })

  test('ignores the same interval on a different date', () => {
    expect(validateBooking({ ...input, date: '2030-06-12' }, [existing], now)).toEqual({ kind: 'valid' })
  })

  test('excludes the edited booking by id', () => {
    expect(validateBooking(input, [existing], now, existing.id)).toEqual({ kind: 'valid' })
  })

  test('still checks other bookings when editing', () => {
    expect(validateBooking(input, [existing, { ...existing, id: 'other' }], now, existing.id))
      .toEqual({ kind: 'conflict', bookingIds: ['other'] })
  })

  test('returns field errors before checking conflicts', () => {
    expect(validateBooking({ ...input, end: '10:29' }, [existing], now)).toEqual({
      kind: 'invalid', errors: [{ field: 'interval', code: 'invalid_duration' }],
    })
  })
})

describe('explicit current local time', () => {
  test.each([
    ['2030-06-09', '12:00', '13:00'],
    ['2030-06-10', '09:00', '10:00'],
    ['2029-12-31', '12:00', '13:00'],
  ])('rejects a past start on %s at %s', (date, start, end) => {
    expect(validateBookingFields({ date, start, end }, now)).toContainEqual({
      field: 'start', code: 'start_in_past',
    })
  })

  test('accepts a start exactly at now', () => {
    expect(validateBooking({ ...input, date: '2030-06-10' }, [], now)).toEqual({ kind: 'valid' })
  })

  test('accepts a later start today', () => {
    expect(validateBooking({ date: '2030-06-10', start: '10:01', end: '10:31' }, [], now))
      .toEqual({ kind: 'valid' })
  })

  test.each([new Date(2030, 5, 10, 10, 0, 1), new Date(2030, 5, 10, 10, 0, 0, 1)])(
    'does not truncate seconds or milliseconds of now', (currentTime) => {
      expect(validateBookingFields({ ...input, date: '2030-06-10' }, currentTime))
        .toContainEqual({ field: 'start', code: 'start_in_past' })
    },
  )

  test('rejects an invalid now as a caller error', () => {
    expect(() => validateBookingFields(input, new Date(Number.NaN))).toThrow(RangeError)
  })
})

describe('contract format', () => {
  test.each(['2030-02-29', '2030-04-31', '2030-13-01', '2030-00-01', '2030-06-00', '2030-6-11', '', '0000-01-01', '1900-02-29'])('rejects invalid date %s', (date) => {
    expect(validateBookingFields({ ...input, date }, now)).toContainEqual({ field: 'date', code: 'invalid_date' })
  })

  test.each(['2032-02-29', '2400-02-29'])('accepts a real leap date %s', (date) => {
    expect(validateBooking({ ...input, date }, [], now)).toEqual({ kind: 'valid' })
  })

  test.each(['9:00', '24:00', '10:60', '10:00:00', '', ' 10:00'])('rejects invalid time %s in either field', (time) => {
    expect(validateBookingFields({ ...input, start: time }, now)).toContainEqual({ field: 'start', code: 'invalid_time' })
    expect(validateBookingFields({ ...input, end: time }, now)).toContainEqual({ field: 'end', code: 'invalid_time' })
  })

  test('does not mutate inputs, bookings or now', () => {
    const frozenInput = Object.freeze({ ...input })
    const frozenBookings = Object.freeze([Object.freeze({ ...existing })])
    const timestamp = now.getTime()
    validateBooking(frozenInput, frozenBookings, now)
    expect(frozenInput).toEqual(input)
    expect(frozenBookings).toEqual([existing])
    expect(now.getTime()).toBe(timestamp)
  })
})
