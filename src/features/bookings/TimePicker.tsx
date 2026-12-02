import { useEffect, useRef, useState } from 'react'
import { timeLabel } from './presentation'

function typedMinutes(value: string): number | undefined {
  const match = /^(\d{1,2})(?::(\d{0,2}))?$/.exec(value)
  if (!match) return undefined
  const hour = Number(match[1])
  const minute = Number(match[2] || 0)
  return hour < 24 && minute < 60 ? hour * 60 + minute : undefined
}

export function TimePicker({ id, label, value, min, max, disabled, invalid, describedBy, onChange }: {
  id: string; label: string; value: string; min: number; max: number
  disabled: boolean; invalid: boolean; describedBy: string | undefined; onChange: (value: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [navigated, setNavigated] = useState<number | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const visible = open && !disabled
  const options = Array.from({ length: Math.max(0, Math.floor(max / 15) - Math.ceil(min / 15) + 1) },
    (_, index) => Math.ceil(min / 15) * 15 + index * 15)
  const target = navigated ?? typedMinutes(value) ?? min
  const active = options.reduce<number | undefined>((nearest, option) =>
    nearest === undefined || Math.abs(option - target) < Math.abs(nearest - target) ? option : nearest, undefined)
  const parsed = /^\d{1,2}:\d{2}$/.test(value) ? typedMinutes(value) : undefined
  const valid = parsed !== undefined && parsed >= min && parsed <= max
  const inputError = value !== '' && !valid && !visible
  const optionId = (time: number) => `${id}-option-${time}`

  useEffect(() => {
    if (!visible || active === undefined) return
    const option = document.getElementById(`${id}-option-${active}`)
    const container = list.current
    if (!option || !container) return
    // Scroll only the list; typing must not move the whole page.
    container.scrollTop = Math.max(0, option.offsetTop - (container.clientHeight - option.offsetHeight) / 2)
  }, [visible, active, id])

  function choose(time: number) {
    input.current?.focus()
    onChange(timeLabel(time))
    setOpen(false)
    setNavigated(null)
  }

  return <div className="time-picker">
    <div className="time-input-wrap">
      <input ref={input} id={id} type="text" role="combobox" inputMode="text" autoComplete="off"
        className="time-input" placeholder="чч:мм" maxLength={5} value={value} disabled={disabled}
        aria-autocomplete="list" aria-haspopup="listbox" aria-expanded={visible}
        aria-controls={visible ? id + '-list' : undefined}
        aria-activedescendant={visible && active !== undefined ? optionId(active) : undefined}
        aria-invalid={invalid || inputError} aria-describedby={[describedBy, inputError ? id + '-input-error' : ''].filter(Boolean).join(' ')}
        onFocus={() => { setOpen(true); setNavigated(null) }}
        onClick={() => setOpen(true)}
        onChange={(event) => {
          const next = event.target.value
          if (!/^\d{0,2}(?::\d{0,2})?$/.test(next)) return
          onChange(next)
          setNavigated(null)
          setOpen(true)
        }}
        onBlur={() => {
          setOpen(false)
          setNavigated(null)
          if (valid && parsed !== undefined && value !== timeLabel(parsed)) onChange(timeLabel(parsed))
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setOpen(false); setNavigated(null) }
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            const index = active === undefined ? -1 : options.indexOf(active)
            const next = visible ? index + (event.key === 'ArrowDown' ? 1 : -1) : index
            setNavigated(options[Math.max(0, Math.min(options.length - 1, next))] ?? null)
            setOpen(true)
          }
          if (event.key === 'Enter' && visible) {
            event.preventDefault()
            if (navigated !== null && active !== undefined) choose(active)
            else if (valid && parsed !== undefined) choose(parsed)
            else if (/^\d{1,2}:?$/.test(value) && typedMinutes(value.replace(/:$/, '')) !== undefined && active !== undefined) choose(active)
          }
        }} />
      <svg className="time-chevron" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="m6 9 6 6 6-6" /></svg>
    </div>
    {visible && <div className="time-dropdown" onMouseDown={(event) => event.preventDefault()}>
      <p className="time-range">{timeLabel(min)}–{timeLabel(max)} · ввод чч:мм</p>
      <div ref={list} id={id + '-list'} role="listbox" aria-label={label + ': варианты времени'} className="time-options">
        {options.map((time) => <div key={time} id={optionId(time)} role="option" aria-selected={time === active}
          className="time-option" onClick={() => choose(time)}>
          {timeLabel(time)}<span aria-hidden="true">{time === active ? '✓' : ''}</span>
        </div>)}
      </div>
    </div>}
    {inputError && <p id={id + '-input-error'} className="field-error">Введите время в формате чч:мм от {timeLabel(min)} до {timeLabel(max)}.</p>}
  </div>
}
