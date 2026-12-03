import { useEffect, useRef, useState } from 'react'
import { useCreateBookingMutation, useUpdateBookingMutation } from './api'
import type { Booking, BookingFieldError, BookingInput } from './domain'
import { validateBooking, WORK_START } from './domain'
import { BookingForm } from './BookingForm'
import type { FormValues } from './BookingForm'
import { dateLabel, fieldMessages, localDate } from './presentation'

const deletedBookingMessage = 'Бронирование уже удалено. Расписание обновлено. Введённые данные сохранены. Отмените редактирование, чтобы создать новую встречу.'

function serverErrors(error: unknown): BookingFieldError[] {
  if (typeof error !== 'object' || error === null || !('data' in error)) return []
  const data = error.data
  if (typeof data !== 'object' || data === null || !('errors' in data) || !Array.isArray(data.errors)) return []
  return data.errors.filter((item: unknown): item is BookingFieldError =>
    typeof item === 'object' && item !== null && 'field' in item && 'code' in item &&
    typeof item.field === 'string' && ['date', 'start', 'end', 'interval'].includes(item.field) &&
    typeof item.code === 'string' && Object.hasOwn(fieldMessages, item.code))
}

export function BookingEditor({ date, booking, bookings, now, blocked, pastDate, refresh, onSuccess, onCancel }: {
  date: string; booking: Booking | null; bookings: readonly Booking[]; now: Date; blocked: boolean; pastDate: boolean
  refresh: () => Promise<unknown>; onSuccess: () => void; onCancel: () => void
}) {
  const [values, setValues] = useState<FormValues>({ title: booking?.title ?? '', start: booking?.start ?? '', end: booking?.end ?? '' })
  const [attempted, setAttempted] = useState(false)
  const [message, setMessage] = useState('')
  const [remoteErrors, setRemoteErrors] = useState<BookingFieldError[]>([])
  const [saving, setSaving] = useState(false)
  const [refreshFailed, setRefreshFailed] = useState(false)
  const [missingBooking, setMissingBooking] = useState(false)
  const locked = useRef(false)
  const mounted = useRef(false)
  const titleRef = useRef<HTMLInputElement>(null)
  const [create] = useCreateBookingMutation()
  const [update] = useUpdateBookingMutation()
  useEffect(() => {
    mounted.current = true
    if (booking) titleRef.current?.focus()
    return () => { mounted.current = false }
  }, [booking])
  const input: BookingInput = { ...values, date }
  const minStart = date === localDate(now)
    ? Math.max(WORK_START, Math.ceil(now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60 + now.getMilliseconds() / 60000))
    : WORK_START
  const result = validateBooking(input, bookings, now, booking?.id)
  const errors = remoteErrors.length ? remoteErrors : attempted && result.kind === 'invalid' ? result.errors : []
  const recoveredMessage = missingBooking ? deletedBookingMessage : 'Расписание обновлено. Проверьте интервал и выберите свободное время. Введённые данные сохранены.'
  const formMessage = refreshFailed && !blocked ? recoveredMessage : message

  async function submit() {
    if (locked.current || blocked || missingBooking || (pastDate && !booking)) return
    setAttempted(true)
    setRemoteErrors([])
    const validation = validateBooking(input, bookings, new Date(), booking?.id)
    if (validation.kind !== 'valid') {
      if (validation.kind === 'invalid') setRemoteErrors(validation.errors)
      requestAnimationFrame(() => {
        if (!mounted.current) return
        document.querySelector<HTMLElement>('#booking-start[aria-invalid="true"], #booking-end[aria-invalid="true"]')?.focus()
      })
      return
    }
    locked.current = true
    setSaving(true)
    setMessage('')
    setRefreshFailed(false)
    try {
      await (booking ? update({ id: booking.id, originalDate: date, changes: input }) : create(input)).unwrap()
      if (!mounted.current) return
      setValues({ title: '', start: '', end: '' })
      setAttempted(false)
      onSuccess()
    } catch (error) {
      if (!mounted.current) return
      if (typeof error === 'object' && error !== null && 'status' in error && error.status === 409) {
        setMessage('Сервер отклонил бронирование: время уже занято. Введённые данные сохранены. Обновляем расписание…')
        try {
          await refresh()
          if (mounted.current) setMessage('Расписание обновлено. Проверьте интервал и выберите свободное время. Введённые данные сохранены.')
        } catch {
          if (mounted.current) {
            setRefreshFailed(true)
            setMessage('Не удалось обновить расписание после конфликта. Данные формы сохранены. Нажмите «Повторить загрузку» в расписании.')
          }
        }
      } else if (booking && typeof error === 'object' && error !== null && 'status' in error && error.status === 404) {
        setMissingBooking(true)
        setMessage('Бронирование уже удалено. Введённые данные сохранены. Обновляем расписание…')
        try {
          await refresh()
          if (mounted.current) setMessage(deletedBookingMessage)
        } catch {
          if (mounted.current) {
            setRefreshFailed(true)
            setMessage('Бронирование уже удалено. Не удалось обновить расписание. Данные формы сохранены. Нажмите «Повторить загрузку» в расписании.')
          }
        }
      } else {
        setRemoteErrors(serverErrors(error))
        setMessage('Не удалось сохранить бронирование. Проверьте поля и попробуйте ещё раз.')
      }
    } finally {
      locked.current = false
      if (mounted.current) setSaving(false)
    }
  }

  return <aside className="panel editor-panel" aria-labelledby="editor-heading">
    <p className="eyebrow">{booking ? 'ИЗМЕНЕНИЕ ПЛАНОВ' : 'МЕСТО ДЛЯ ВАШИХ ИДЕЙ'}</p>
    <h2 id="editor-heading" className="section-heading">{booking ? 'Редактировать бронь' : 'Новая встреча'}</h2>
    <p className="muted text-sm mb-6">{dateLabel(date)}</p>
    {pastDate && !booking && <p className="notice mb-5">Этот день уже прошёл. Создание бронирований недоступно.</p>}
    <BookingForm values={values} minStart={minStart} onChange={(next) => { setValues(next); setRemoteErrors([]); setMessage(''); setRefreshFailed(false) }}
      onSubmit={() => { void submit() }} editing={!!booking} busy={saving} blocked={blocked || missingBooking || (pastDate && !booking)}
      errors={errors} conflict={attempted && result.kind === 'conflict'} message={formMessage} titleRef={titleRef} onCancel={onCancel} />
    <div className="form-note"><span aria-hidden="true">ⓘ</span><p>От 30 минут до 2 часов.<br />Рабочий день: 09:00–18:00.<br />Бронирования не должны пересекаться.</p></div>
  </aside>
}
