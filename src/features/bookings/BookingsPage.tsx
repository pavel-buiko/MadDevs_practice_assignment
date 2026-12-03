import { useEffect, useRef, useState } from 'react'
import { ThemeToggle } from '../../app/ThemeToggle'
import { Button } from '../../shared/ui/Button'
import { useDeleteBookingMutation, useGetBookingsQuery } from './api'
import type { Booking } from './domain'
import { DatePicker } from './DatePicker'
import { Timeline } from './Timeline'
import { BookingEditor } from './BookingEditor'
import { DeleteConfirmation } from './DeleteConfirmation'
import { localDate } from './presentation'

function BookingDay({ date, now }: { date: string; now: Date }) {
  const query = useGetBookingsQuery(date)
  const [editing, setEditing] = useState<Booking | null>(null)
  const [deleting, setDeleting] = useState<Booking | null>(null)
  const [deleteError, setDeleteError] = useState('')
  const [notice, setNotice] = useState('')
  const [remove, removal] = useDeleteBookingMutation()
  const heading = useRef<HTMLHeadingElement>(null)
  const alive = useRef(false)
  const deleteLock = useRef(false)
  const deleteOpener = useRef<HTMLElement | null>(null)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const bookings = query.currentData ?? []
  const refresh = () => query.refetch().unwrap()
  async function retryLoad() {
    try {
      await refresh()
      if (alive.current) setNotice('Расписание обновлено.')
    } catch { /* The query error keeps the retry action visible. */ }
  }
  function finishDelete(message: string) {
    if (editing?.id === deleting?.id) setEditing(null)
    setDeleting(null)
    setNotice(message)
    requestAnimationFrame(() => { if (alive.current) heading.current?.focus({ preventScroll: true }) })
  }
  async function confirmDelete() {
    if (!deleting || deleteLock.current) return
    deleteLock.current = true
    try {
      await remove({ id: deleting.id, date }).unwrap()
      if (!alive.current) return
      finishDelete('Бронирование удалено.')
    } catch (error) {
      if (!alive.current) return
      if (typeof error === 'object' && error !== null && 'status' in error && error.status === 404) {
        finishDelete('Бронирование уже удалено. Обновляем расписание…')
        try {
          await refresh()
          if (alive.current) setNotice('Бронирование уже удалено. Расписание обновлено.')
        } catch {
          if (alive.current) setNotice('Бронирование уже удалено. Не удалось обновить расписание. Нажмите «Повторить загрузку».')
        }
      } else {
        setDeleteError('Не удалось удалить бронирование. Попробуйте ещё раз.')
      }
    } finally { deleteLock.current = false }
  }
  return <div className="workspace">
    <section className="panel schedule-panel" aria-labelledby="schedule-heading" aria-busy={query.isFetching}>
      <div className="schedule-header"><div><h2 id="schedule-heading" ref={heading} tabIndex={-1} className="section-heading">План дня</h2>
        <p className="muted text-sm">{bookings.length} бронирований · одна переговорная</p></div>
        <span className="room-badge"><span aria-hidden="true" />Переговорная № 1</span></div>
      <div role="status" className="status-line">{notice || (query.isFetching ? 'Загрузка расписания…' : '')}</div>
      {query.isError && <div role="alert" className="notice notice-error mb-5">Не удалось загрузить расписание. Данные могут быть устаревшими.
        <Button className="mt-3" disabled={query.isFetching} onClick={() => { void retryLoad() }}>Повторить загрузку</Button></div>}
      {!query.isError && query.currentData && bookings.length === 0 && <p className="empty-message">День свободен. Запланируйте первую встречу.</p>}
      {query.currentData && <Timeline date={date} bookings={bookings} now={now}
        onEdit={(booking) => { setEditing(booking); setNotice('') }}
        onDelete={(booking) => { deleteOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; setDeleteError(''); setDeleting(booking) }} />}
      {!query.currentData && !query.isError && <div className="loading-placeholder">Загружаем ваш день…</div>}
      <div className="timeline-legend"><span><i className="legend-booked" />Занято</span><span><i className="legend-free" />Свободно</span><span><i className="legend-past" />Прошедшее время</span></div>
    </section>
    <BookingEditor key={editing?.id ?? 'new'} date={date} booking={editing} bookings={bookings} now={now}
      blocked={!query.currentData || query.isFetching || query.isError} pastDate={date < localDate(now)} refresh={refresh}
      onCancel={() => { setEditing(null); heading.current?.focus() }}
      onSuccess={() => { setEditing(null); setNotice('Бронирование сохранено.'); heading.current?.focus() }} />
    {deleting && <DeleteConfirmation booking={deleting} busy={removal.isLoading} error={deleteError} returnFocus={deleteOpener}
      onCancel={() => setDeleting(null)} onConfirm={() => { void confirmDelete() }} />}
  </div>
}

export function BookingsPage() {
  // Локальные часы машины допустимы только для тестового задания.
  // В production нужны серверное время и явно заданный часовой пояс переговорной.
  const [now, setNow] = useState(() => new Date())
  const [date, setDate] = useState(() => localDate(new Date()))
  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(interval)
  }, [])
  return <>
    <header className="app-header"><div className="header-inner"><div className="brand"><span className="brand-icon" aria-hidden="true">п</span><span>Переговорная<span className="brand-caption">ПРОСТРАНСТВО ДЛЯ ВСТРЕЧ</span></span></div><ThemeToggle /></div></header>
    <main id="main" className="app-main">
      <div className="page-intro"><div><p className="eyebrow">ВСТРЕЧАЙТЕСЬ. ОБСУЖДАЙТЕ. СОЗДАВАЙТЕ.</p><h1>Бронирование переговорной</h1><p className="muted">Хорошим идеям нужно своё время и место.</p></div><span className="day-mark" aria-hidden="true">09 — 18</span></div>
      <DatePicker date={date} today={localDate(now)} onChange={setDate} />
      <BookingDay key={date} date={date} now={now} />
      <footer className="app-footer"><span>Переговорная · рабочий день без пересечений</span><span>Время указано в вашем часовом поясе</span></footer>
    </main>
  </>
}
