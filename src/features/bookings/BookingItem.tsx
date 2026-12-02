import type { Booking } from './domain'
import { minutes } from './presentation'
import { Button } from '../../shared/ui/Button'

export function BookingItem({ booking, past, onEdit, onDelete }: {
  booking: Booking; past: boolean; onEdit: (booking: Booking) => void; onDelete: (booking: Booking) => void
}) {
  return <article className={`booking-item ${past ? 'booking-past' : ''}`}
    style={{ top: `${(minutes(booking.start) - 540) / 540 * 100}%`, height: `${(minutes(booking.end) - minutes(booking.start)) / 540 * 100}%` }}
    aria-label={`${booking.title || 'Без названия'}, ${booking.start}–${booking.end}${past ? ', завершено' : ''}`}>
    <div className="booking-content">
      <strong className="truncate">{booking.title || 'Без названия'}</strong>
      <span className="text-xs">{booking.start}–{booking.end} · {minutes(booking.end) - minutes(booking.start)} мин{past ? ' · завершено' : ''}</span>
    </div>
    <Button variant="quiet" className="booking-action" onClick={() => onEdit(booking)} aria-label={`Редактировать ${booking.title || 'бронирование'} ${booking.start}`} title="Редактировать">
      <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15z" /></svg>
    </Button>
    <Button variant="quiet" className="booking-action" onClick={() => onDelete(booking)} aria-label={`Удалить ${booking.title || 'бронирование'} ${booking.start}`} title="Удалить">
      <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 10v7m4-7v7" /></svg>
    </Button>
  </article>
}
