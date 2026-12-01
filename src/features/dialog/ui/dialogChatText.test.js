import { describe, it, expect } from 'vitest'
import { introMessages, outroMessages, goLabel, chatVoiceLines, OUTRO_VOICE } from './dialogChatText.js'
import { buildStats } from './dialogStats.js'
import { MIKAFE } from '../engine/mikafeSample.js'

const summary = (over = {}) => ({ lights: { used: 0, left: 3, ticketOk: true, clean: true }, targetHits: [{ role: 'target', help: 0 }, { role: 'transfer', help: 0 }], assisted: [], omitted: [], note: null, ...over })
const stats = (log = [], sum = summary()) => buildStats(log, sum, MIKAFE)
const outro = (o = {}) => outroMessages({ stats: stats(), summary: summary(), dialog: MIKAFE, ...o })
const text = m => m.map(x => x.text).join(' | ')

describe('introMessages: диалог перед кафе', () => {
  const m = introMessages(MIKAFE)
  it('начинается с видео-кружка Пита, дальше текст, голосовое, картинка-схема, текст — по очереди', () => {
    expect(m.map(x => x.kind)).toEqual(['circle', 'text', 'text', 'voice', 'rules', 'text', 'text'])
    expect(m[0].lines.length).toBeGreaterThanOrEqual(2)
  })
  it('по правилам уроков: текст короткий (≈120 знаков), длинное — голосовым; без родовых форм', () => {
    for (const x of m.filter(y => y.kind === 'text')) expect(x.text.length).toBeLessThanOrEqual(120)
    expect(m.find(x => x.kind === 'voice').text.length).toBeGreaterThan(60)
    expect(text(m)).not.toMatch(/застрял|сказал|позвал/i)
  })
  it('озвучиваемое — без точек, многоточий, восклицательных знаков и тире', () => {
    for (const t of chatVoiceLines(MIKAFE)) expect(t).not.toMatch(/[.!…—–]/)
  })
  it('брифинг сценария и свои сообщения автора', () => {
    expect(m.find(x => x.id === 'brief').text).toBe(MIKAFE.scene.brief.ru)
    expect(introMessages({ intro: ['Привет', { text: 'Ещё', tone: 'ok' }] })).toEqual([{ id: 'i0', kind: 'text', text: 'Привет' }, { id: 'i1', kind: 'text', text: 'Ещё', tone: 'ok' }])
  })
  it('кнопка: кафе, своя подпись, запасная', () => {
    expect(goLabel(MIKAFE)).toBe('Отправиться в кафе')
    expect(goLabel({ scene: { go: 'Войти' } })).toBe('Войти')
    expect(goLabel({})).toBe('Начать сценку')
  })
  it('голосовые строки чата: кружок, голосовые и три заключения', () => {
    const lines = chatVoiceLines(MIKAFE)
    for (const v of Object.values(OUTRO_VOICE)) expect(lines).toContain(v)
    expect(lines).toContain('привет, это Пит')
  })
})

describe('outroMessages: разбор по настоящей статистике', () => {
  it('идеальный проход: помощи не было, неточностей нет, обе фразы сами, голосовое «clean»', () => {
    const m = outro({ reward: { awarded: 12, ticket: { ok: true, clean: true } }, finalTicket: { moduleId: 'M' } })
    const t = text(m)
    expect(t).toMatch(/не обращались ни разу/)
    expect(t).toMatch(/неточностей.*не было/)
    expect(t).toMatch(/пропущенных частей нет/)
    expect(t).toMatch(/прозвучала сама, без подсказок/)
    expect(t).toMatch(/\+12 XP/)
    expect(t).toMatch(/Чистый финал/)
    expect(m.at(-1)).toEqual({ id: 'closing', kind: 'voice', text: OUTRO_VOICE.clean })
  })
  it('сколько раз обращались и на каких вопросах (склонение)', () => {
    const log = [{ who: 'you', kind: 'help', turn: 'taste' }, { who: 'you', kind: 'help', turn: 'taste' }, { who: 'you', kind: 'side', intent: 'help', turn: 'order' }]
    const t = text(outro({ stats: stats(log) }))
    expect(t).toMatch(/обращались 3 раза: про твою фразу и про заказ/)
    expect(text(outro({ stats: stats([{ who: 'you', kind: 'help', turn: 'taste' }]) }))).toMatch(/обращались 1 раз: про твою фразу/)
  })
  it('неточно: что сказали и чего не хватило; не расслышала; пропущено; артикль', () => {
    const t = text(outro({ stats: stats([{ who: 'you', kind: 'near', text: "I'm try to please both", missed: ['trying'], turn: 'taste' }]) }))
    expect(t).toMatch(/неточно вышло «I'm try to please both», не хватило: trying/)
    expect(text(outro({ stats: stats([{ who: 'you', kind: 'none', turn: 'size' }, { who: 'you', kind: 'silence', turn: 'size' }]) }))).toMatch(/Мия не расслышала 2 раза/)
    const sk = outro({ stats: stats([], summary({ assisted: [{ turn: 'taste', forced: true }], targetHits: [{ role: 'transfer', help: 0 }], omitted: [{ turn: 'order', words: ['a'] }] })) })
    expect(text(sk)).toMatch(/про твою фразу: эту часть я подсказал целиком/)
    expect(text(sk)).toMatch(/слово «a» \(артикль\)/)
    expect(text(sk)).toMatch(/так и не прозвучала/)
    expect(sk.at(-1).text).toBe(OUTRO_VOICE.assisted)
  })
  it('с подсказкой — голосовое «helped»; не финал модуля — билета нет; сбой сети — честная строка', () => {
    const m = outro({ stats: stats([{ who: 'you', kind: 'help', turn: 'taste' }]), reward: { awarded: 0, ticket: null, failed: true }, finalTicket: null })
    expect(m.at(-1).text).toBe(OUTRO_VOICE.helped)
    expect(m.find(x => x.id === 'ticket')).toBeUndefined()
    expect(m.find(x => x.id === 'fail').text).toMatch(/не дошли/)
  })
  it('сообщения короткие: текст ≤ 120 знаков; озвучиваемое без . ! … —', () => {
    const m = outro({ stats: stats([{ who: 'you', kind: 'help', turn: 'taste' }, { who: 'you', kind: 'near', text: 'x', missed: ['a', 'b'], turn: 'order' }]) })
    for (const x of m.filter(y => y.kind === 'text')) expect(x.text.length).toBeLessThanOrEqual(120)
    for (const x of m.filter(y => y.kind === 'voice')) expect(x.text).not.toMatch(/[.!…—–]/)
  })
})
