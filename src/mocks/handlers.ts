import type { RequestHandler } from 'msw'

// Shared by the browser worker and the test server. No booking API yet.
export const handlers: RequestHandler[] = []
