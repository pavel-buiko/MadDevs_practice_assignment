import { api } from '../../shared/api/api'
import type { Booking, BookingInput } from './domain'

export const bookingsApi = api.injectEndpoints({
  endpoints: (build) => ({
    getBookings: build.query<Booking[], string>({
      query: (date) => ({ url: 'bookings', params: { date } }),
      providesTags: (_result, _error, date) => [{ type: 'Bookings', id: date }],
    }),
    createBooking: build.mutation<Booking, BookingInput>({
      query: (body) => ({ url: 'bookings', method: 'POST', body }),
      invalidatesTags: (result) => result ? [{ type: 'Bookings', id: result.date }] : [],
    }),
    updateBooking: build.mutation<Booking, {
      id: string
      originalDate: string
      changes: Partial<BookingInput>
    }>({
      query: ({ id, changes }) => ({ url: `bookings/${encodeURIComponent(id)}`, method: 'PATCH', body: changes }),
      invalidatesTags: (result, _error, { originalDate }) => result
        ? [...new Set([originalDate, result.date])].map((id) => ({ type: 'Bookings' as const, id }))
        : [],
    }),
    deleteBooking: build.mutation<void, { id: string; date: string }>({
      query: ({ id }) => ({ url: `bookings/${encodeURIComponent(id)}`, method: 'DELETE' }),
      invalidatesTags: (_result, error, { date }) => error ? [] : [{ type: 'Bookings', id: date }],
    }),
  }),
})

export const {
  useGetBookingsQuery, useCreateBookingMutation, useUpdateBookingMutation, useDeleteBookingMutation,
} = bookingsApi
