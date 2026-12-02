import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createAppStore } from '../../app/store'
import { server } from '../../mocks/server'
import { createBookingHandlers } from '../../mocks/handlers'
import { createBookingStore, createDemoBookings } from '../../mocks/booking-store'
import { bookingsApi } from './api'
import type { Booking, BookingInput } from './domain'

const now = new Date(2030, 5, 10, 10)
const date = '2030-06-11'
const otherDate = '2030-06-12'
const input: BookingInput = { date, start: '10:00', end: '11:00', title: 'Встреча' }
let memory: ReturnType<typeof createBookingStore>
let appStore: ReturnType<typeof createAppStore>

beforeEach(() => {
  memory = createBookingStore([], () => now)
  server.use(...createBookingHandlers(memory))
  appStore = createAppStore()
})
afterEach(() => appStore.dispatch(bookingsApi.util.resetApiState()))

function send(method: string, path = '', body?: unknown) {
  return fetch(`http://localhost/api/bookings${path}`, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }),
  })
}
async function create(body: BookingInput = input): Promise<Booking> {
  const response = await send('POST', '', body)
  expect(response.status).toBe(201)
  return await response.json() as Booking
}
async function list(day = date): Promise<Booking[]> {
  const response = await send('GET', `?date=${day}`)
  expect(response.status).toBe(200)
  return await response.json() as Booking[]
}

test('HTTP CRUD, partial PATCH and date isolation', async () => {
  expect(await list()).toEqual([])
  const first = await create()
  const second = await create({ ...input, date: otherDate })
  expect(await list()).toEqual([first])
  expect(await list(otherDate)).toEqual([second])
  const edited = await send('PATCH', `/${first.id}`, { title: 'Новое название' })
  expect(edited.status).toBe(200)
  expect(await edited.json()).toEqual({ ...first, title: 'Новое название' })
  expect((await send('DELETE', `/${first.id}`)).status).toBe(204)
  expect(await list()).toEqual([])
  expect(await list(otherDate)).toEqual([second])
})

test.each([
  null, [], {}, { ...input, start: 10 }, { ...input, title: 5 }, { ...input, id: 'client-id' },
  { ...input, date: '2030-02-29' }, { ...input, start: '9:00' },
  { ...input, start: '08:59' }, { ...input, end: '18:01' },
  { ...input, end: '10:29' }, { ...input, end: '12:01' },
  { ...input, end: '10:00' }, { ...input, start: '12:00' },
  { ...input, date: '2030-06-09' }, { ...input, date: '2030-06-10', start: '09:00', end: '10:00' },
])('server rejects invalid POST data without writing: %j', async (body) => {
  const before = await list()
  expect((await send('POST', '', body)).status).toBe(400)
  expect(await list()).toEqual(before)
})

test.each(['', '?date=2030-02-29', '?date=2030-6-11'])('GET rejects invalid date: %s', async (query) => {
  expect((await send('GET', query)).status).toBe(400)
})

test('malformed JSON returns 400 for POST and PATCH', async () => {
  const booking = await create()
  for (const [method, suffix] of [['POST', ''], ['PATCH', `/${booking.id}`]] as const) {
    const response = await fetch(`http://localhost/api/bookings${suffix}`, {
      method, body: '{', headers: { 'Content-Type': 'application/json' },
    })
    expect(response.status).toBe(400)
  }
  expect(await list()).toEqual([booking])
})

test('editing excludes itself, but detects another booking; failures leave all data intact', async () => {
  const first = await create()
  const second = await create({ ...input, start: '11:00', end: '12:00' })
  expect((await send('PATCH', `/${first.id}`, input)).status).toBe(200)
  const before = await list()
  for (const method of ['POST', 'PATCH']) {
    const response = await send(method, method === 'POST' ? '' : `/${first.id}`, {
      ...input, start: '11:00', end: '12:00',
    })
    expect(response.status).toBe(409)
    expect(await response.json()).toMatchObject({ code: 'conflict', bookingIds: [second.id] })
    expect(await list()).toEqual(before)
  }
  expect((await send('PATCH', `/${first.id}`, { end: '10:29' })).status).toBe(400)
  expect((await send('PATCH', `/${first.id}`, { id: 'replacement' })).status).toBe(400)
  expect(await list()).toEqual(before)
})

test('two simultaneous POSTs for a free interval result in exactly one booking', async () => {
  const responses = await Promise.all([send('POST', '', input), send('POST', '', input)])
  expect(responses.map((response) => response.status).sort()).toEqual([201, 409])
  expect(await list()).toHaveLength(1)
})

test('two simultaneous edits into a free interval result in exactly one successful edit', async () => {
  const first = await create({ ...input, start: '09:00', end: '10:00' })
  const second = await create({ ...input, start: '12:00', end: '13:00' })
  const responses = await Promise.all([first, second].map((booking) =>
    send('PATCH', `/${booking.id}`, { start: '14:00', end: '15:00' }),
  ))
  expect(responses.map((response) => response.status).sort()).toEqual([200, 409])
  const bookings = await list()
  expect(bookings.filter((booking) => booking.start === '14:00')).toHaveLength(1)
  const rejected = responses[0]?.status === 409 ? first : second
  expect(bookings).toContainEqual(rejected)
})

test('PATCH and DELETE of missing booking return 404 without changes', async () => {
  const booking = await create()
  expect((await send('PATCH', '/missing', input)).status).toBe(404)
  expect((await send('DELETE', '/missing')).status).toBe(404)
  expect(await list()).toEqual([booking])
})

test('demo seed is deterministic for the supplied local date', async () => {
  const seed = createDemoBookings(now)
  server.use(...createBookingHandlers(createBookingStore(seed, () => now)))
  expect(seed).toHaveLength(2)
  expect(seed.every((booking) => booking.date === date)).toBe(true)
  expect(await list()).toEqual(seed)
})

test('RTK Query CRUD refetches only affected date caches, including both dates on a move', async () => {
  const listSpy = vi.spyOn(memory, 'list')
  const firstList = appStore.dispatch(bookingsApi.endpoints.getBookings.initiate(date))
  const secondList = appStore.dispatch(bookingsApi.endpoints.getBookings.initiate(otherDate))
  await Promise.all([firstList.unwrap(), secondList.unwrap()])
  const getCached = (day: string) => bookingsApi.endpoints.getBookings.select(day)(appStore.getState()).data
  const booking = await appStore.dispatch(bookingsApi.endpoints.createBooking.initiate(input)).unwrap()
  await vi.waitFor(() => expect(getCached(date)).toEqual([booking]))
  expect(getCached(otherDate)).toEqual([])
  expect(listSpy.mock.calls.filter(([day]) => day === otherDate)).toHaveLength(1)

  const updated = await appStore.dispatch(bookingsApi.endpoints.updateBooking.initiate({
    id: booking.id, originalDate: date, changes: { date: otherDate },
  })).unwrap()
  await vi.waitFor(() => {
    expect(getCached(date)).toEqual([])
    expect(getCached(otherDate)).toEqual([updated])
  })
  const callsBeforeDelete = listSpy.mock.calls.filter(([day]) => day === date).length
  await appStore.dispatch(bookingsApi.endpoints.deleteBooking.initiate({ id: booking.id, date: otherDate })).unwrap()
  await vi.waitFor(() => expect(getCached(otherDate)).toEqual([]))
  expect(listSpy.mock.calls.filter(([day]) => day === date)).toHaveLength(callsBeforeDelete)
  firstList.unsubscribe()
  secondList.unsubscribe()
})

test('RTK Query surfaces 409 without optimistic changes or automatic invalidation', async () => {
  const booking = await create()
  const subscription = appStore.dispatch(bookingsApi.endpoints.getBookings.initiate(date))
  await subscription.unwrap()
  const listSpy = vi.spyOn(memory, 'list')
  const createRequest = appStore.dispatch(bookingsApi.endpoints.createBooking.initiate(input))
  expect(bookingsApi.endpoints.getBookings.select(date)(appStore.getState()).data).toEqual([booking])
  await expect(createRequest.unwrap()).rejects.toMatchObject({ status: 409, data: { code: 'conflict' } })
  const other = await create({ ...input, start: '12:00', end: '13:00' })
  const patchRequest = appStore.dispatch(bookingsApi.endpoints.updateBooking.initiate({
    id: booking.id, originalDate: date, changes: { start: other.start, end: other.end },
  }))
  await expect(patchRequest.unwrap()).rejects.toMatchObject({ status: 409 })
  expect(bookingsApi.endpoints.getBookings.select(date)(appStore.getState()).data).toEqual([booking])
  expect(listSpy).not.toHaveBeenCalled()
  subscription.unsubscribe()
})
