import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

vi.mock('../../../shared/api/supabase.js', () => ({ supabase: {} }))
vi.mock('../../feed/feedSoundReport.js', () => ({ feedSoundReport: () => 'звук' }))
vi.mock('../../../styles/persona-log.css', () => ({}))
vi.mock('../../../styles/send-log-button.css', () => ({}))
vi.mock('../../../styles/send-log-popup.css', () => ({}))
const { personaLogShown } = await import('./personaLog.js')
const { default: PersonaLogButton } = await import('./PersonaLogButton.jsx')

// «📤 лог» в режиме ученика: видит только настоящий админ, который смотрит приложение как новенький / как пользователь
describe('кнопка лога чужой персоны', () => {
  it('админ в режиме «я новенький» и в «режиме пользователя» — видит; в самой админке — нет', () => {
    expect(personaLogShown({ isRealAdmin: true, newbie: true, userMode: false, tab: 'feed' })).toBe(true)
    expect(personaLogShown({ isRealAdmin: true, newbie: false, userMode: true, tab: 'learn' })).toBe(true)
    expect(personaLogShown({ isRealAdmin: true, newbie: true, userMode: false, tab: 'admin' })).toBe(false)
  })
  it('настоящий ученик (в том числе с флагом новичка в хранилище) и админ в обычном режиме — не видят', () => {
    expect(personaLogShown({ isRealAdmin: false, newbie: true, userMode: true, tab: 'feed' })).toBe(false)
    expect(personaLogShown({ isRealAdmin: true, newbie: false, userMode: false, tab: 'feed' })).toBe(false)
  })
  it('рисуется той же кнопкой отправки в GitHub (SendLogButton), ученику — пусто', () => {
    const on = renderToStaticMarkup(<PersonaLogButton isRealAdmin newbie tab="feed" />)
    expect(on).toContain('sendLogBtn personaLogBtn')
    expect(on).toContain('data-testid="persona-log"')
    expect(renderToStaticMarkup(<PersonaLogButton isRealAdmin={false} newbie tab="feed" />)).toBe('')
  })
})
