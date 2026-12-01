import { describe, it, expect } from 'vitest'
import { introMessages, outroMessages, goLabel } from './dialogChatText.js'
import { MIKAFE } from '../engine/mikafeSample.js'

const summary = (over = {}) => ({ lights: { used: 0, left: 3, ticketOk: true, clean: true }, targetHits: [{ role: 'target', help: 0 }, { role: 'transfer', help: 0 }], assisted: [], omitted: [], note: null, ...over })

describe('introMessages / goLabel', () => {
  it('по умолчанию: Пит встречает, брифинг из сценария, как это работает, картинка-схема, про помощь', () => {
    const m = introMessages(MIKAFE)
    expect(m.map(x => x.id)).toEqual(['hi', 'brief', 'how', 'rules', 'help'])
    expect(m.find(x => x.id === 'brief').text).toBe(MIKAFE.scene.brief.ru)
    expect(m.find(x => x.id === 'rules').kind).toBe('rules')
    expect(m.find(x => x.id === 'help').text).toMatch(/Pit, help/)
  })
  it('автор может задать свои сообщения (строки и объекты)', () => {
    const m = introMessages({ intro: ['Привет', { text: 'Схема', kind: 'rules' }] })
    expect(m).toEqual([{ id: 'i0', text: 'Привет' }, { id: 'i1', text: 'Схема', kind: 'rules' }])
  })
  it('кнопка: кафе, своя подпись, запасная', () => {
    expect(goLabel(MIKAFE)).toBe('Отправиться в кафе')
    expect(goLabel({ scene: { go: 'Войти' } })).toBe('Войти')
    expect(goLabel({})).toBe('Начать сценку')
  })
})

describe('outroMessages: разбор Пита после сцены', () => {
  const fin = { moduleId: 'M' }
  it('чистый проход: без подсказок, сам(а) 2 из 2, XP и билет', () => {
    const m = outroMessages({ summary: summary(), reward: { awarded: 12, ticket: { ok: true, clean: true } }, finalTicket: fin })
    const text = m.map(x => x.text).join('|')
    expect(text).toMatch(/подсказки не понадобились/)
    expect(text).toMatch(/2 из 2/)
    expect(text).toMatch(/\+12 XP/)
    expect(text).toMatch(/Чистый финал/)
  })
  it('с подсказками и замечанием про артикль', () => {
    const m = outroMessages({
      summary: summary({ lights: { used: 2, left: 1, ticketOk: true, clean: false }, note: { kind: 'article', word: 'a', count: 1 }, targetHits: [{ help: 1 }, { help: 0 }] }),
      reward: { awarded: 0, ticket: { ok: true } }, finalTicket: fin,
    })
    const text = m.map(x => x.text).join('|')
    expect(text).toMatch(/в 2 ходах/)
    expect(text).toMatch(/1 из 2/)
    expect(text).toMatch(/артикль/)
    expect(text).toMatch(/Золотой билет получен/)
    expect(text).not.toMatch(/XP/)
  })
  it('не финал модуля: строки про билет нет; сбой сети — честная строка', () => {
    const m = outroMessages({ summary: summary(), reward: { awarded: 0, ticket: null, failed: true }, finalTicket: null })
    expect(m.find(x => x.id === 'ticket')).toBeUndefined()
    expect(m.find(x => x.id === 'fail').text).toMatch(/не дошли/)
  })
  it('ровно одна подсказка — «в 1 ходе»', () => {
    const m = outroMessages({ summary: summary({ lights: { used: 1, left: 2, ticketOk: true, clean: false } }) })
    expect(m.find(x => x.id === 'lights').text).toMatch(/в 1 ходе/)
  })
})
