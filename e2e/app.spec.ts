import { expect, test } from '@playwright/test'

test('application starts with browser mocks enabled', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Бронирование переговорной' })).toBeVisible()
  await expect.poll(() => page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration()
    return registration?.active?.scriptURL
  })).toContain('/mockServiceWorker.js')
  expect(errors).toEqual([])
})
