import { http, HttpResponse } from 'msw'
import { createBookingStore, createDemoBookings } from './booking-store'

export function createBookingHandlers(store: ReturnType<typeof createBookingStore>) {
  return [
    http.get('*/api/bookings', ({ request }) => {
      const result = store.list(new URL(request.url).searchParams.get('date') ?? '')
      return result.ok ? HttpResponse.json(result.data) : HttpResponse.json(result.error, { status: result.status })
    }),
    http.post('*/api/bookings', async ({ request }) => {
      let body: unknown
      try { body = await request.json() } catch {
        return HttpResponse.json({ code: 'invalid_data' }, { status: 400 })
      }
      const result = store.create(body)
      return result.ok ? HttpResponse.json(result.data, { status: 201 }) : HttpResponse.json(result.error, { status: result.status })
    }),
    http.patch('*/api/bookings/:id', async ({ request, params }) => {
      let body: unknown
      try { body = await request.json() } catch {
        return HttpResponse.json({ code: 'invalid_data' }, { status: 400 })
      }
      const result = store.update(String(params.id), body)
      return result.ok ? HttpResponse.json(result.data) : HttpResponse.json(result.error, { status: result.status })
    }),
    http.delete('*/api/bookings/:id', ({ params }) => {
      const result = store.delete(String(params.id))
      return result.ok ? new HttpResponse(null, { status: 204 }) : HttpResponse.json(result.error, { status: result.status })
    }),
  ]
}

export const handlers = createBookingHandlers(createBookingStore(createDemoBookings(new Date())))
