import type { RefObject } from 'react'
import type { BookingFieldError } from './domain'
import { MAX_DURATION, MIN_DURATION, WORK_END, WORK_START } from './domain'
import { fieldMessages, minutes, timeLabel } from './presentation'
import { Button } from '../../shared/ui/Button'
import { TimePicker } from './TimePicker'

export interface FormValues { title: string; start: string; end: string }

export function BookingForm({ values, minStart, onChange, onSubmit, editing, busy, blocked, errors, conflict, message, titleRef, onCancel }: {
  values: FormValues; onChange: (values: FormValues) => void; onSubmit: () => void
  minStart: number
  editing: boolean; busy: boolean; blocked: boolean; errors: BookingFieldError[]
  conflict: boolean; message: string; titleRef: RefObject<HTMLInputElement | null>; onCancel: () => void
}) {
  const errorFor = (field: BookingFieldError['field']) => errors.filter((error) => error.field === field).map((error) => fieldMessages[error.code]).join(' ')
  const start = values.start ? minutes(values.start) : WORK_START
  const startValid = /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(values.start)
  const endValid = /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(values.end)
  const endMin = start + MIN_DURATION
  const endMax = Math.min(start + MAX_DURATION, WORK_END)
  const noStartsAvailable = minStart > WORK_END - MIN_DURATION
  const startInPast = startValid && start < minStart
  const validInterval = startValid && endValid && start >= minStart && start <= WORK_END - MIN_DURATION && minutes(values.end) >= endMin && minutes(values.end) <= endMax
  function changeStart(value: string) {
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) || minutes(value) < minStart || minutes(value) > WORK_END - MIN_DURATION) {
      onChange({ ...values, start: value })
      return
    }
    const nextStart = minutes(value)
    const nextEnd = Math.max(nextStart + MIN_DURATION, Math.min(endValid ? minutes(values.end) : nextStart + MIN_DURATION, nextStart + MAX_DURATION, WORK_END))
    onChange({ ...values, start: value, end: timeLabel(nextEnd) })
  }
  return <form noValidate onSubmit={(event) => { event.preventDefault(); onSubmit() }} aria-busy={busy}>
    <fieldset disabled={busy || blocked} className="form-fields">
      <legend className="sr-only">{editing ? 'Редактирование бронирования' : 'Новое бронирование'}</legend>
      <div><label htmlFor="booking-title">Название <span className="muted font-normal">· необязательно</span></label>
        <input ref={titleRef} id="booking-title" value={values.title} placeholder="Например, встреча команды" onChange={(event) => onChange({ ...values, title: event.target.value })} /></div>
      <div className="grid grid-cols-2 gap-3">{(['start', 'end'] as const).map((field) => <div key={field}>
        <label htmlFor={`booking-${field}`}>{field === 'start' ? 'Начало' : 'Окончание'}</label>
        <TimePicker id={`booking-${field}`} label={field === 'start' ? 'Начало' : 'Окончание'} value={values[field]}
          min={field === 'start' ? minStart : startValid ? endMin : WORK_START + MIN_DURATION} max={field === 'start' ? WORK_END - MIN_DURATION : startValid ? endMax : WORK_END}
          disabled={busy || blocked || noStartsAvailable || (field === 'end' && !startValid)} invalid={!!errorFor(field) || (field === 'start' && startInPast) || (field === 'end' && !!errorFor('interval'))}
          describedBy={[errorFor(field) ? `${field}-error` : '', field === 'start' && startInPast ? 'start-in-past' : '', field === 'end' && errorFor('interval') ? 'interval-error' : '', 'booking-time-hint'].filter(Boolean).join(' ')}
          onChange={(value) => field === 'start' ? changeStart(value) : onChange({ ...values, end: value })} />
        {errorFor(field) && <p className="field-error" id={`${field}-error`}>{errorFor(field)}</p>}
      </div>)}</div>
      <p id="booking-time-hint" className="muted text-xs" aria-live="polite">{noStartsAvailable ? 'На сегодня больше нет допустимого времени для начала встречи. Выберите другой день.' : startValid ? `Окончание: ${timeLabel(endMin)}–${timeLabel(endMax)}. При смене начала окончание корректируется автоматически.` : `Введите начало в формате чч:мм: ${timeLabel(minStart)}–17:30. В списке — шаг 15 минут, вручную — любая минута.`}</p>
      {startInPast && <p id="start-in-past" className="field-error" role="alert">Выбранное начало уже в прошлом. Выберите новое время.</p>}
      {errorFor('interval') && <p id="interval-error" role="alert" className="field-error">{errorFor('interval')}</p>}
      {errorFor('date') && <p role="alert" className="field-error">{errorFor('date')}</p>}
      {conflict && <p role="alert" className="notice notice-error">Этот интервал пересекается с другой бронью. Выберите другое время.</p>}
      <Button type="submit" variant="primary" className="w-full" disabled={busy || blocked || !validInterval}>{busy ? 'Сохранение…' : editing ? 'Сохранить изменения' : 'Создать бронирование'}<span aria-hidden="true">↗</span></Button>
    </fieldset>
    {message && <p role="alert" className="notice notice-error mt-4">{message}</p>}
    {editing && <Button className="w-full mt-3" disabled={busy} onClick={onCancel}>Отменить редактирование</Button>}
  </form>
}
