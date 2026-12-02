import { render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { expect, test } from 'vitest'
import { App } from './App'
import { createAppStore } from './store'

test('renders the application with its store provider', () => {
  render(<Provider store={createAppStore()}><App /></Provider>)
  expect(screen.getByRole('heading', { name: 'Бронирование переговорной' })).toBeVisible()
})
