import { useEffect, useState } from 'react'
import { Button } from '../shared/ui/Button'

function initialTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem('booking-theme')
    if (saved === 'light' || saved === 'dark') return saved
  } catch { /* Storage can be unavailable in private environments. */ }
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function ThemeToggle() {
  const [theme, setTheme] = useState(initialTheme)
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  return <Button onClick={() => {
    const next = theme === 'light' ? 'dark' : 'light'
    setTheme(next)
    try { localStorage.setItem('booking-theme', next) } catch { /* Keep theme in memory. */ }
  }}
    aria-label={theme === 'light' ? 'Включить тёмную тему' : 'Включить светлую тему'}>
    <span aria-hidden="true">{theme === 'light' ? '◐' : '☀'}</span>
    <span>{theme === 'light' ? 'Тёмная тема' : 'Светлая тема'}</span>
  </Button>
}
