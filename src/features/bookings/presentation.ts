import type { BookingFieldError } from './domain'

export function localDate(date: Date): string {
  return `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function shiftDate(date: string, days: number): string {
  const value = new Date(`${date}T12:00:00`)
  value.setDate(value.getDate() + days)
  return localDate(value)
}

export function dateLabel(date: string): string {
  return new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', year: 'numeric' })
    .format(new Date(`${date}T12:00:00`))
}

export function minutes(time: string): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
}

export function timeLabel(value: number): string {
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`
}

export const fieldMessages: Record<BookingFieldError['code'], string> = {
  invalid_date: 'Укажите корректную дату.',
  invalid_time: 'Укажите время в формате ЧЧ:ММ.',
  outside_working_hours: 'Время должно быть в пределах 09:00–18:00.',
  invalid_order: 'Окончание должно быть позже начала.',
  invalid_duration: 'Продолжительность — от 30 до 120 минут.',
  start_in_past: 'Начало бронирования не может быть в прошлом.',
}
