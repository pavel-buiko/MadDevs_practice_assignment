import { http, HttpResponse } from 'msw'
import { expect, test } from 'vitest'
import { server } from '../mocks/server'
import { createAppStore } from '../app/store'
import { api } from '../shared/api/api'

// A test-only endpoint verifies RTK Query middleware and MSW integration.
const testApi = api.injectEndpoints({
  endpoints: (build) => ({
    infrastructureCheck: build.query<{ ok: boolean }, void>({
      query: () => 'http://localhost/__test__/infrastructure',
    }),
  }),
})

test('RTK Query reads an HTTP response intercepted by MSW', async () => {
  server.use(http.get('http://localhost/__test__/infrastructure', () =>
    HttpResponse.json({ ok: true }),
  ))
  const store = createAppStore()
  const request = store.dispatch(testApi.endpoints.infrastructureCheck.initiate())
  try {
    await expect(request.unwrap()).resolves.toEqual({ ok: true })
  } finally {
    request.unsubscribe()
    store.dispatch(api.util.resetApiState())
  }
})
