import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { App } from '../../app/App'
import { createAppStore } from '../../app/store'
import { api } from '../../shared/api/api'
import { server } from '../../mocks/server'
import { createBookingHandlers } from '../../mocks/handlers'
import { createBookingStore } from '../../mocks/booking-store'
import { Timeline } from './Timeline'
import type { Booking } from './domain'

const now = new Date(2030, 5, 10, 8)
const day = '2030-06-10'
let memory: ReturnType<typeof createBookingStore>
let store: ReturnType<typeof createAppStore>

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(now)
  localStorage.clear()
  delete document.documentElement.dataset.theme
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value(this: HTMLDialogElement) { this.setAttribute('open', '') } })
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute('open') } })
  memory = createBookingStore([], () => new Date())
  server.use(...createBookingHandlers(memory))
  store = createAppStore()
})
afterEach(() => {
  store.dispatch(api.util.resetApiState())
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function show() { return render(<Provider store={store}><App /></Provider>) }
async function loaded() { await screen.findByText('День свободен. Запланируйте первую встречу.') }
function pickTime(label: string, value: string) {
  const input = screen.getByLabelText(label, { exact: true })
  fireEvent.focus(input)
  fireEvent.change(input, { target: { value } })
  fireEvent.keyDown(input, { key: 'Enter' })
}
function fill(title = 'Командная встреча', start = '09:07', end = '09:37') {
  fireEvent.change(screen.getByLabelText(/Название/), { target: { value: title } })
  pickTime('Начало', start)
  pickTime('Окончание', end)
}
function submit() { fireEvent.click(screen.getByRole('button', { name: /Создать бронирование|Сохранить изменения/ })) }

test.each([
  [new Date(2030, 5, 10, 8), '09', '00'],
  [new Date(2030, 5, 10, 10, 15), '10', '15'],
  [new Date(2030, 5, 10, 10, 15, 1), '10', '16'],
  [new Date(2030, 5, 10, 10, 15, 0, 1), '10', '16'],
  [new Date(2030, 5, 10, 17, 30), '17', '30'],
])('today offers only starts at or after local time %s', async (current, hour, minute) => {
  vi.setSystemTime(current)
  show()
  await loaded()
  fireEvent.focus(screen.getByLabelText('Начало'))
  const list = screen.getByRole('listbox')
  const earliest = Number(hour) * 60 + Number(minute)
  for (const option of within(list).getAllByRole('option')) {
    const [h, m] = option.textContent.replace('✓', '').split(':').map(Number)
    expect(h! * 60 + m!).toBeGreaterThanOrEqual(earliest)
  }
  fireEvent.change(screen.getByLabelText('Начало'), { target: { value: '08:00' } })
  expect(screen.getByRole('button', { name: 'Создать бронирование' })).toBeDisabled()
  pickTime('Начало', `${hour}:${minute}`)
  expect(screen.getByRole('button', { name: 'Создать бронирование' })).toBeEnabled()
})

test.each([new Date(2030, 5, 10, 17, 30, 0, 1), new Date(2030, 5, 10, 18)])(
  'when no 30-minute interval remains, offers another date instead of an invalid picker: %s', async (current) => {
    vi.setSystemTime(current)
    show()
    await loaded()
    expect(screen.getByLabelText('Начало')).toBeDisabled()
    expect(screen.getByLabelText('Окончание')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Создать бронирование' })).toBeDisabled()
    expect(screen.getByText(/На сегодня больше нет допустимого времени/)).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Следующий день' }))
    await loaded()
    pickTime('Начало', '09:00')
    expect(screen.getByRole('button', { name: 'Создать бронирование' })).toBeEnabled()
  },
)

test('clock updates invalidate a selected start and an open picker draft without losing form values', async () => {
  vi.setSystemTime(new Date(2030, 5, 10, 10, 15))
  show()
  await loaded()
  fill('Не потерять', '10:15', '10:45')
  expect(screen.getByRole('button', { name: 'Создать бронирование' })).toBeEnabled()
  fireEvent.click(screen.getByLabelText('Начало'))
  fireEvent.focus(screen.getByLabelText('Начало'))
  vi.setSystemTime(new Date(2030, 5, 10, 10, 15, 1))
  await waitFor(() => expect(screen.queryByRole('option', { name: '10:15' })).not.toBeInTheDocument(), { timeout: 2500 })
  expect(screen.getByRole('button', { name: 'Создать бронирование' })).toBeDisabled()
  expect(screen.getByText('Выбранное начало уже в прошлом. Выберите новое время.')).toBeVisible()
  expect(screen.getByLabelText(/Название/)).toHaveValue('Не потерять')
  expect(screen.getByLabelText('Начало')).toHaveValue('10:15')
  expect(screen.getByLabelText('Окончание')).toHaveValue('10:45')
  fireEvent.keyDown(screen.getByLabelText('Начало'), { key: 'Escape' })
  pickTime('Начало', '10:16')
  expect(screen.getByRole('button', { name: 'Создать бронирование' })).toBeEnabled()
  vi.setSystemTime(new Date(2030, 5, 10, 17, 30, 1))
  await waitFor(() => expect(screen.getByLabelText('Начало')).toBeDisabled(), { timeout: 2500 })
  expect(screen.getByRole('button', { name: 'Создать бронирование' })).toBeDisabled()
  expect(screen.getByLabelText(/Название/)).toHaveValue('Не потерять')
})

test('create, edit, cancel deletion and confirm deletion through the real API', async () => {
  const user = userEvent.setup()
  show()
  await loaded()
  fill()
  submit()
  const edit = await screen.findByRole('button', { name: 'Редактировать Командная встреча 09:07' })
  expect(screen.getByLabelText(/Название/)).toHaveValue('')
  await user.click(screen.getByText('Командная встреча', { exact: true }))
  await user.click(screen.getByText('09:07–09:37 · 30 мин', { exact: true }))
  expect(screen.getByRole('heading', { name: 'Новая встреча' })).toBeVisible()
  expect(screen.getByLabelText(/Название/)).toHaveValue('')
  await user.click(edit)
  expect(screen.getByLabelText(/Название/)).toHaveFocus()
  fill('Планирование', '09:08', '10:08')
  submit()
  await screen.findByRole('button', { name: 'Редактировать Планирование 09:08' })
  const remove = screen.getByRole('button', { name: 'Удалить Планирование 09:08' })
  await user.click(remove)
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Отмена' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(remove).toHaveFocus()
  await user.click(remove)
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Удалить' }))
  await screen.findByText('Бронирование удалено.')
  expect(screen.queryByRole('button', { name: /Редактировать Планирование/ })).not.toBeInTheDocument()
})

test('editable selectors suggest quarter hours, accept arbitrary minutes and reject incomplete or invalid intervals', async () => {
  const create = vi.spyOn(memory, 'create')
  show()
  await loaded()
  expect(screen.getByLabelText('Окончание')).toBeDisabled()
  const input = screen.getByLabelText('Начало')
  fireEvent.focus(input)
  fireEvent.change(input, { target: { value: '13' } })
  expect(screen.getByRole('option', { name: '13:00' })).toHaveAttribute('aria-selected', 'true')
  expect(screen.getByRole('button', { name: 'Создать бронирование' })).toBeDisabled()
  fireEvent.keyDown(input, { key: 'ArrowDown' })
  expect(screen.getByRole('option', { name: '13:15' })).toHaveAttribute('aria-selected', 'true')
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(input).toHaveValue('13:15')
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  pickTime('Начало', '09:07')
  expect(screen.getByLabelText('Окончание')).toHaveValue('11:07')
  pickTime('Окончание', '09:36')
  expect(screen.getByRole('button', { name: 'Создать бронирование' })).toBeDisabled()
  pickTime('Окончание', '11:08')
  expect(screen.getByRole('button', { name: 'Создать бронирование' })).toBeDisabled()
  pickTime('Окончание', '11:07')
  expect(screen.getByRole('button', { name: 'Создать бронирование' })).toBeEnabled()
  pickTime('Начало', '17:30')
  expect(screen.getByLabelText('Окончание')).toHaveValue('18:00')
  fireEvent.focus(input)
  expect(screen.queryByRole('option', { name: '17:45' })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('option', { name: '17:15' }))
  expect(input).toHaveValue('17:15')
  expect(create).not.toHaveBeenCalled()
})

test('time inputs reject letters and extra separators without blocking normal editing', async () => {
  const user = userEvent.setup()
  show()
  await loaded()
  const input = screen.getByLabelText('Начало')
  await user.type(input, 'ab10:07xyz')
  expect(input).toHaveValue('10:07')
  fireEvent.change(input, { target: { value: '12:ab' } })
  expect(input).toHaveValue('10:07')
  fireEvent.change(input, { target: { value: '10::07' } })
  expect(input).toHaveValue('10:07')
  await user.clear(input)
  await user.paste('13:17')
  expect(input).toHaveValue('13:17')
  expect(screen.getByLabelText('Окончание')).toHaveValue('13:47')
})

test.each(['', ':', '12:', '25:99'])(
  'changing start safely restores an incomplete or invalid end: %j', async (draft) => {
    show()
    await loaded()
    pickTime('Начало', '10:00')
    fireEvent.change(screen.getByLabelText('Окончание'), { target: { value: draft } })
    pickTime('Начало', '10:30')
    expect(screen.getByLabelText('Начало')).toHaveValue('10:30')
    expect(screen.getByLabelText('Окончание')).toHaveValue('11:00')
    expect(screen.getByRole('button', { name: 'Создать бронирование' })).toBeEnabled()
    submit()
    await screen.findByRole('button', { name: 'Редактировать бронирование 10:30' })
  },
)

test('409 keeps every field, refreshes the list and revalidates the interval', async () => {
  let posts = 0
  server.use(http.post('*/api/bookings', () => {
    posts++
    memory.create({ date: day, start: '09:07', end: '09:37', title: 'Другая встреча' })
    return HttpResponse.json({ code: 'conflict' }, { status: 409 })
  }))
  show()
  await loaded()
  fill()
  submit()
  await screen.findByText(/Расписание обновлено. Проверьте интервал/)
  expect(screen.getByLabelText(/Название/)).toHaveValue('Командная встреча')
  expect(screen.getByLabelText('Начало')).toHaveValue('09:07')
  expect(screen.getByLabelText('Окончание')).toHaveValue('09:37')
  expect(screen.getByText(/Этот интервал пересекается/)).toBeVisible()
  expect(screen.getByRole('button', { name: 'Редактировать Другая встреча 09:07' })).toBeVisible()
  submit()
  expect(posts).toBe(1)
})

test('failed refresh after 409 preserves the form and can be retried', async () => {
  let failList = false
  server.use(
    http.get('*/api/bookings', () => failList ? HttpResponse.json({}, { status: 503 }) : HttpResponse.json([])),
    http.post('*/api/bookings', () => { failList = true; return HttpResponse.json({ code: 'conflict' }, { status: 409 }) }),
  )
  show()
  await loaded()
  fill()
  submit()
  await screen.findByText(/Не удалось обновить расписание после конфликта/)
  expect(screen.getByLabelText(/Название/)).toHaveValue('Командная встреча')
  expect(screen.getByRole('button', { name: 'Создать бронирование' })).toBeDisabled()
  failList = false
  fireEvent.click(screen.getByRole('button', { name: 'Повторить загрузку' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Создать бронирование' })).toBeEnabled())
  expect(screen.getByLabelText('Начало')).toHaveValue('09:07')
})

test.each([false, true])('404 after concurrent deletion preserves the form and recovers the list (refresh fails: %s)', async (failRefresh) => {
  const created = memory.create({ date: day, start: '10:00', end: '11:00', title: 'Удалена извне' })
  if (!created.ok) throw new Error('Failed to seed booking')
  let failList = false
  server.use(http.get('*/api/bookings', () => {
    if (failList) return HttpResponse.json({}, { status: 503 })
    const result = memory.list(day)
    return HttpResponse.json(result.ok ? result.data : [])
  }))
  const patch = vi.spyOn(memory, 'update')
  show()
  fireEvent.click(await screen.findByRole('button', { name: 'Редактировать Удалена извне 10:00' }))
  fill('Сохранить мои изменения', '10:07', '10:37')
  memory.delete(created.data.id)
  failList = failRefresh
  submit()
  if (failRefresh) {
    await screen.findByText(/Бронирование уже удалено. Не удалось обновить расписание/)
    expect(screen.getByRole('button', { name: 'Редактировать Удалена извне 10:00' })).toBeVisible()
    expect(screen.getByLabelText(/Название/)).toHaveValue('Сохранить мои изменения')
    failList = false
    fireEvent.click(screen.getByRole('button', { name: 'Повторить загрузку' }))
  }
  await screen.findByText(/Бронирование уже удалено. Расписание обновлено/)
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Редактировать Удалена извне 10:00' })).not.toBeInTheDocument())
  expect(screen.getByLabelText(/Название/)).toHaveValue('Сохранить мои изменения')
  expect(screen.getByLabelText('Начало')).toHaveValue('10:07')
  expect(screen.getByLabelText('Окончание')).toHaveValue('10:37')
  const save = screen.getByRole('button', { name: 'Сохранить изменения' })
  expect(save).toBeDisabled()
  fireEvent.submit(save.closest('form')!)
  expect(patch).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByRole('button', { name: 'Отменить редактирование' }))
  expect(screen.getByRole('heading', { name: 'Новая встреча' })).toBeVisible()
  fill('Новая встреча после восстановления', '10:07', '10:37')
  submit()
  await screen.findByRole('button', { name: 'Редактировать Новая встреча после восстановления 10:07' })
})

test('late mutation result does not clear a form on another day; old bookings never appear there', async () => {
  let release!: () => void
  let posts = 0
  const pending = new Promise<void>((resolve) => { release = resolve })
  server.use(http.post('*/api/bookings', async () => {
    posts++
    await pending
    return HttpResponse.json({ id: 'late', date: day, title: 'Старая дата', start: '09:07', end: '09:37' }, { status: 201 })
  }))
  show()
  await loaded()
  fill('Старая дата')
  submit()
  expect(screen.getByRole('button', { name: 'Сохранение…' })).toBeDisabled()
  fireEvent.submit(screen.getByRole('button', { name: 'Сохранение…' }).closest('form')!)
  await waitFor(() => expect(posts).toBe(1))
  fireEvent.click(screen.getByRole('button', { name: 'Следующий день' }))
  await loaded()
  fill('Новый день', '14:00', '15:00')
  await act(async () => { release(); await pending })
  await waitFor(() => expect(store.getState().api.mutations).toEqual({}))
  expect(screen.getByLabelText(/Название/)).toHaveValue('Новый день')
  expect(screen.queryByRole('button', { name: /Редактировать Старая дата/ })).not.toBeInTheDocument()
})

test('a late editing 404 does not refresh or overwrite the form on another date', async () => {
  memory.create({ date: day, start: '10:00', end: '11:00', title: 'Старая дата' })
  let release!: () => void
  const pending = new Promise<void>((resolve) => { release = resolve })
  server.use(http.patch('*/api/bookings/:id', async () => {
    await pending
    return HttpResponse.json({ code: 'not_found' }, { status: 404 })
  }))
  show()
  fireEvent.click(await screen.findByRole('button', { name: 'Редактировать Старая дата 10:00' }))
  fill('Несохранённые изменения', '10:07', '10:37')
  submit()
  expect(screen.getByRole('button', { name: 'Сохранение…' })).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: 'Следующий день' }))
  await loaded()
  fill('Новый день', '14:07', '14:37')
  const list = vi.spyOn(memory, 'list')
  await act(async () => { release(); await pending })
  await waitFor(() => expect(store.getState().api.mutations).toEqual({}))
  expect(screen.getByLabelText(/Название/)).toHaveValue('Новый день')
  expect(screen.getByLabelText('Начало')).toHaveValue('14:07')
  expect(screen.getByRole('button', { name: 'Создать бронирование' })).toBeEnabled()
  expect(screen.queryByText(/Бронирование уже удалено/)).not.toBeInTheDocument()
  expect(list).not.toHaveBeenCalled()
})

test('switching date immediately hides the old list while the new day is loading', async () => {
  memory.create({ date: day, start: '10:00', end: '11:00', title: 'Только сегодня' })
  let release!: () => void
  const pending = new Promise<void>((resolve) => { release = resolve })
  server.use(http.get('*/api/bookings', async ({ request }) => {
    const requestedDate = new URL(request.url).searchParams.get('date') ?? ''
    if (requestedDate !== day) await pending
    const result = memory.list(requestedDate)
    return HttpResponse.json(result.ok ? result.data : [])
  }))
  show()
  await screen.findByRole('button', { name: 'Редактировать Только сегодня 10:00' })
  fireEvent.click(screen.getByRole('button', { name: 'Следующий день' }))
  expect(screen.queryByRole('button', { name: /Редактировать Только сегодня/ })).not.toBeInTheDocument()
  expect(screen.getByText('Загружаем ваш день…')).toBeVisible()
  await act(async () => { release(); await pending })
  await loaded()
  fireEvent.click(screen.getByRole('button', { name: 'Сегодня' }))
  await screen.findByRole('button', { name: 'Редактировать Только сегодня 10:00' })
})

test('server field errors preserve input and a failed deletion keeps confirmation open', async () => {
  server.use(http.post('*/api/bookings', () => HttpResponse.json({
    code: 'invalid_data', errors: [{ field: 'start', code: 'start_in_past' }],
  }, { status: 400 })))
  show()
  await loaded()
  fill()
  submit()
  await screen.findByText('Начало бронирования не может быть в прошлом.')
  expect(screen.getByLabelText(/Название/)).toHaveValue('Командная встреча')
  expect(screen.getByLabelText('Начало')).toHaveAttribute('aria-invalid', 'true')
  memory.create({ date: '2030-06-11', start: '10:00', end: '11:00', title: 'Не удалять' })
  fireEvent.click(screen.getByRole('button', { name: 'Следующий день' }))
  await screen.findByRole('button', { name: 'Удалить Не удалять 10:00' })
  server.use(http.delete('*/api/bookings/:id', () => HttpResponse.json({}, { status: 500 })))
  fireEvent.click(screen.getByRole('button', { name: 'Удалить Не удалять 10:00' }))
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Удалить' }))
  await screen.findByText('Не удалось удалить бронирование. Попробуйте ещё раз.')
  expect(screen.getByRole('dialog')).toBeVisible()
  expect(memory.list('2030-06-11')).toMatchObject({ ok: true, data: [{ title: 'Не удалять' }] })
})

test.each([false, true])('DELETE 404 closes confirmation, exits editing and refreshes the list (refresh fails: %s)', async (failRefresh) => {
  const created = memory.create({ date: day, start: '10:00', end: '11:00', title: 'Удалили раньше' })
  if (!created.ok) throw new Error('Failed to seed booking')
  let failList = false
  server.use(http.get('*/api/bookings', () => {
    if (failList) return HttpResponse.json({}, { status: 503 })
    const result = memory.list(day)
    return HttpResponse.json(result.ok ? result.data : [])
  }))
  show()
  fireEvent.click(await screen.findByRole('button', { name: 'Редактировать Удалили раньше 10:00' }))
  fireEvent.click(screen.getByRole('button', { name: 'Удалить Удалили раньше 10:00' }))
  memory.delete(created.data.id)
  const remove = vi.spyOn(memory, 'delete')
  failList = failRefresh
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Удалить' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(screen.getByRole('heading', { name: 'Новая встреча' })).toBeVisible()
  if (failRefresh) {
    await screen.findByText(/Бронирование уже удалено. Не удалось обновить расписание/)
    expect(screen.getByRole('button', { name: 'Создать бронирование' })).toBeDisabled()
    failList = false
    fireEvent.click(screen.getByRole('button', { name: 'Повторить загрузку' }))
  } else {
    await screen.findByText('Бронирование уже удалено. Расписание обновлено.')
  }
  await loaded()
  expect(screen.queryByRole('button', { name: 'Удалить Удалили раньше 10:00' })).not.toBeInTheDocument()
  if (failRefresh) {
    await screen.findByText('Расписание обновлено.')
    expect(screen.queryByText(/Не удалось обновить расписание/)).not.toBeInTheDocument()
  }
  expect(remove).toHaveBeenCalledTimes(1)
  fill('После удаления', '10:07', '10:37')
  submit()
  await screen.findByRole('button', { name: 'Редактировать После удаления 10:07' })
})

test('a late DELETE 404 leaves another date and its draft untouched', async () => {
  memory.create({ date: day, start: '10:00', end: '11:00', title: 'Старая дата' })
  let release!: () => void
  const pending = new Promise<void>((resolve) => { release = resolve })
  server.use(http.delete('*/api/bookings/:id', async () => {
    await pending
    return HttpResponse.json({ code: 'not_found' }, { status: 404 })
  }))
  show()
  fireEvent.click(await screen.findByRole('button', { name: 'Удалить Старая дата 10:00' }))
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Удалить' }))
  fireEvent.click(screen.getByRole('button', { name: 'Следующий день' }))
  await loaded()
  fill('Черновик другого дня', '14:07', '14:37')
  const list = vi.spyOn(memory, 'list')
  await act(async () => { release(); await pending })
  await waitFor(() => expect(store.getState().api.mutations).toEqual({}))
  expect(screen.getByLabelText(/Название/)).toHaveValue('Черновик другого дня')
  expect(screen.queryByText(/Бронирование уже удалено/)).not.toBeInTheDocument()
  expect(list).not.toHaveBeenCalled()
})

test('past day cannot create or save a past booking, but deletion is allowed', async () => {
  const past: Booking = { id: 'past', date: '2030-06-09', start: '09:00', end: '10:00', title: 'Архив' }
  server.use(...createBookingHandlers(createBookingStore([past], () => now)))
  show()
  fireEvent.click(screen.getByRole('button', { name: 'Предыдущий день' }))
  await screen.findByRole('button', { name: 'Редактировать Архив 09:00' })
  expect(screen.getByRole('button', { name: 'Создать бронирование' })).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: 'Редактировать Архив 09:00' }))
  submit()
  expect(screen.getByText('Начало бронирования не может быть в прошлом.')).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Удалить Архив 09:00' }))
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Удалить' }))
  await screen.findByText('Бронирование удалено.')
})

test('loading and initial GET error offer retry without enabling an unsafe form', async () => {
  let resolve!: () => void
  const pending = new Promise<void>((done) => { resolve = done })
  server.use(http.get('*/api/bookings', async () => { await pending; return HttpResponse.json({}, { status: 500 }) }))
  show()
  expect(screen.getByText('Загружаем ваш день…')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Создать бронирование' })).toBeDisabled()
  await act(async () => { resolve(); await pending })
  await screen.findByRole('button', { name: 'Повторить загрузку' })
  server.use(...createBookingHandlers(memory))
  fireEvent.click(screen.getByRole('button', { name: 'Повторить загрузку' }))
  await loaded()
})

test('theme starts from system preference and persists explicit choice', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  const view = show()
  await waitFor(() => expect(document.documentElement.dataset.theme).toBe('dark'))
  fireEvent.click(screen.getByRole('button', { name: 'Включить светлую тему' }))
  expect(localStorage.getItem('booking-theme')).toBe('light')
  view.unmount()
  show()
  expect(document.documentElement.dataset.theme).toBe('light')
})

test('timeline geometry follows arbitrary minutes and displays past time', () => {
  const booking: Booking = { id: 'geometry', date: day, start: '09:07', end: '09:37' }
  render(<Timeline date={day} now={new Date(2030, 5, 10, 10)} bookings={[booking]} onEdit={vi.fn()} onDelete={vi.fn()} />)
  const item = screen.getByRole('article')
  expect(item.style.top).toBe(`${7 / 540 * 100}%`)
  expect(item.style.height).toBe(`${30 / 540 * 100}%`)
  expect(screen.getByLabelText('Прошедшее время')).toBeInTheDocument()
  expect(item).toHaveTextContent('завершено')
})
