import { Button } from '../../shared/ui/Button'
import { isBookingDate } from './domain'
import { dateLabel, shiftDate } from './presentation'

export function DatePicker({ date, today, onChange }: { date: string; today: string; onChange: (date: string) => void }) {
  return <section className="date-bar" aria-label="Выбор дня">
    <div><p className="eyebrow">РАСПИСАНИЕ ПЕРЕГОВОРНОЙ</p>
      <h2 className="date-heading">{dateLabel(date)}</h2>
      <p className="muted text-sm">{new Intl.DateTimeFormat('ru', { weekday: 'long' }).format(new Date(`${date}T12:00:00`))} · 09:00–18:00 · местное время</p>
    </div>
    <div className="date-controls">
      <div className="flex gap-2">
        <Button aria-label="Предыдущий день" disabled={date <= '0001-01-02'} onClick={() => onChange(shiftDate(date, -1))}>←</Button>
        <Button onClick={() => onChange(today)} disabled={date === today}>Сегодня</Button>
        <Button aria-label="Следующий день" disabled={date >= '9999-12-30'} onClick={() => onChange(shiftDate(date, 1))}>→</Button>
      </div>
      <label className="sr-only" htmlFor="selected-date">Дата бронирований</label>
      <input id="selected-date" type="date" className="date-input" value={date} min="0001-01-02" max="9999-12-30"
        onChange={(event) => { if (isBookingDate(event.target.value)) onChange(event.target.value) }} />
    </div>
  </section>
}
