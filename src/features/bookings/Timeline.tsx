import type { Booking } from './domain'
import { BookingItem } from './BookingItem'
import { localDate, minutes } from './presentation'

export function Timeline({ date, bookings, now, onEdit, onDelete }: {
  date: string; bookings: readonly Booking[]; now: Date
  onEdit: (booking: Booking) => void; onDelete: (booking: Booking) => void
}) {
  const today = localDate(now)
  const passed = date < today ? 540 : date === today ? Math.max(0, Math.min(540, now.getHours() * 60 + now.getMinutes() - 540)) : 0
  return <div className="timeline" aria-label="Таймлайн с 09:00 до 18:00">
    <div className="time-axis" aria-hidden="true">{Array.from({ length: 10 }, (_, hour) =>
      <span key={hour} style={{ top: `${hour / 9 * 100}%` }}>{String(hour + 9).padStart(2, '0')}:00</span>)}</div>
    <div className="timeline-track">
      {Array.from({ length: 10 }, (_, hour) => <div key={hour} className="hour-line" style={{ top: `${hour / 9 * 100}%` }} />)}
      {passed > 0 && <div className="past-time" style={{ height: `${passed / 540 * 100}%` }} aria-label="Прошедшее время" />}
      {bookings.map((booking) => <BookingItem key={booking.id} booking={booking} past={date < today || (date === today && minutes(booking.end) <= now.getHours() * 60 + now.getMinutes())} onEdit={onEdit} onDelete={onDelete} />)}
      {date === today && passed > 0 && passed < 540 && <div className="now-line" style={{ top: `${passed / 540 * 100}%` }}><span>Сейчас</span></div>}
    </div>
  </div>
}
