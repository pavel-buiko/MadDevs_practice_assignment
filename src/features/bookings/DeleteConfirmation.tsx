import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'
import type { Booking } from './domain'
import { Button } from '../../shared/ui/Button'

export function DeleteConfirmation({ booking, busy, error, onConfirm, onCancel, returnFocus }: {
  booking: Booking; busy: boolean; error: string; onConfirm: () => void; onCancel: () => void
  returnFocus: RefObject<HTMLElement | null>
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    const opener = returnFocus.current
    element?.showModal()
    return () => {
      element?.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [returnFocus])
  return <dialog ref={dialog} className="delete-dialog" aria-labelledby="delete-heading" aria-describedby="delete-description" aria-busy={busy} tabIndex={-1}
    onKeyDown={(event) => {
      if (event.key !== 'Tab') return
      const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')
      const first = buttons[0]
      const last = buttons[buttons.length - 1]
      if (!first) { event.preventDefault(); event.currentTarget.focus() }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }}
    onCancel={(event) => { event.preventDefault(); if (!busy) onCancel() }}>
    <p className="eyebrow">ПОДТВЕРЖДЕНИЕ</p><h2 id="delete-heading" className="section-heading">Удалить бронирование?</h2>
    <p id="delete-description" className="muted my-4">{booking.title || 'Без названия'} · {booking.start}–{booking.end}. Это действие нельзя отменить.</p>
    {error && <p role="alert" className="notice notice-error mb-4">{error}</p>}
    <div className="flex justify-end gap-3"><Button disabled={busy} onClick={onCancel} autoFocus>Отмена</Button>
      <Button variant="danger" disabled={busy} onClick={onConfirm}>{busy ? 'Удаление…' : 'Удалить'}</Button></div>
  </dialog>
}
