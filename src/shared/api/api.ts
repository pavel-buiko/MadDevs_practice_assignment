import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'

// Feature modules will add endpoints with api.injectEndpoints.
export const api = createApi({
  reducerPath: 'api',
  baseQuery: fetchBaseQuery({
    baseUrl: new URL(import.meta.env.VITE_API_BASE_URL || '/api',
      globalThis.location?.origin ?? 'http://localhost').href,
  }),
  tagTypes: ['Bookings'],
  endpoints: () => ({}),
})
