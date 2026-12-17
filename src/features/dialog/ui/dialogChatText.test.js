import { describe, it, expect } from 'vitest'
import { introMessages, outroMessages, reportData, goLabel, goMessage, chatVoiceLines, OUTRO_VOICE, INTRO_LINES, INTRO_REHEARSE, INTRO_ASK } from './dialogChatText.js'
import { buildStats } from './dialogStats.js'
import { MIKAFE } from '../engine/mikafeSample.js'

const summary = (over = {}) => ({ lights: { used: 0, left: 3, ticketOk: true, clean: true }, targetHits: [{ role: 'target', help: 0 }, { role: 'transfer', help: 0 }], assisted: [], omitted: [], note: null, ...over })
const stats = (log = [], sum = summary()) => buildStats(log, sum, MIKAFE)
const outro = (o = {}) => outroMessages({ stats: stats(), summary: summary(), dialog: MIKAFE, ...o })
const text = m => m.map(x => x.text).join(' | ')

describe('introMessages: диалог перед кафе', () => {
  const m = introMessages(MIKAFE)
  it('только видео-кружок Пита: текста в чате до сцены нет', () => {
    expect(m.map(x => x.kind)).toEqual(['circle'])
    expect(m[0].lines.length).toBeGreaterThanOrEqual(2)
  })
  it('по правилам уроков: текст короткий (≈120 знаков); без родовых форм', () => {
    for (const x of m.filter(y => y.kind === 'text')) expect(x.text.length).toBeLessThanOrEqual(120)
    expect(text(m)).not.toMatch(/застрял|сказал|позвал/i)
  })
  it('озвучиваемое — без точек, многоточий, восклицательных знаков и тире', () => {
    for (const t of chatVoiceLines(MIKAFE)) expect(t).not.toMatch(/[.!…—–]/)
  })
  it('брифинг сценария и свои сообщения автора', () => {
    expect(goMessage(MIKAFE)).toEqual({ id: 'go', kind: 'go', title: 'Отправиться в Микафе', text: MIKAFE.scene.brief.ru }) // задание — на карточке перехода в сцену
    expect(introMessages({ intro: ['Привет', { text: 'Ещё', tone: 'ok' }] })).toEqual([{ id: 'i0', kind: 'text', text: 'Привет' }, { id: 'i1', kind: 'text', text: 'Ещё', tone: 'ok' }])
  })
  it('кнопка: кафе, своя подпись, запасная', () => {
    expect(goLabel(MIKAFE)).toBe('Отправиться в Микафе')
    expect(goLabel({ scene: { place: 'cafe' } })).toBe('Отправиться в кафе')
    expect(goLabel({ scene: { go: 'Войти' } })).toBe('Войти')
    expect(goLabel({})).toBe('Начать сценку')
  })
  it('голосовые строки чата: кружок, голосовые и три заключения', () => {
    const lines = chatVoiceLines(MIKAFE)
    for (const v of Object.values(OUTRO_VOICE)) expect(lines).toContain(v)
    expect(lines).toContain(INTRO_LINES[0])
  })
  it('кружок начинается не с приветствия, а с похвалы за модуль (это его конец), дальше — нужда и задача', () => {
    expect(m[0].lines).toEqual(INTRO_LINES)
    expect(INTRO_LINES.join(' ')).not.toMatch(/привет/i)
    expect(INTRO_LINES[0]).toMatch(/модуль почти позади/)
  })
  it('есть репетиция — кружок зовёт на неё, следом короткий вопрос текстом (выбор — панелью внизу)', () => {
    const withLesson = introMessages({ ...MIKAFE, lesson: { steps: [{ pills: [{ en: 'Hi', ru: 'привет' }] }] } })
    expect(withLesson.map(x => x.kind)).toEqual(['circle', 'text'])
    expect(withLesson[0].lines.at(-1)).toBe(INTRO_REHEARSE)
    expect(withLesson[1].text).toBe(INTRO_ASK)
    expect(INTRO_ASK.length).toBeLessThanOrEqual(40)
  })
})

describe('outroMessages: разбор по настоящей статистике', () => {
  it('просьба Пита (dialog.wish): исполнена — благодарит, нет — грустит, но хвалит; без wish строки нет', () => {
    const d = { ...MIKAFE, wish: { intents: ['both'] } }
    const wish = got => outroMessages({ stats: stats(), summary: { ...summary(), got }, dialog: d }).find(m => m.id === 'wish')?.text
    expect(wish(['hi', 'both'])).toMatch(/как я просил, спасибо/)
    expect(wish(['hi', 'cheese'])).toMatch(/уже успех/)
    expect(outro().some(m => m.id === 'wish')).toBe(false)
  })
  it('продолжение истории: голосовое «вернулись» → «картинка»-итог → одна строка текстом → кружок; не шквал текста', () => {
    const m = outro({ reward: { awarded: 12, ticket: { ok: true, clean: true } }, finalTicket: { moduleId: 'M' } })
    expect(m.map(x => x.kind)).toEqual(['voice', 'report', 'text', 'circle'])
    expect(m[0].text).toBe('ну вот мы и вернулись, я всё записал, смотри, как прошло')
    expect(m[2].text).toMatch(/прозвучала сама, без подсказок/)
    expect(m.at(-1)).toEqual({ id: 'closing', kind: 'circle', lines: [OUTRO_VOICE.clean, 'ты молодец, до встречи'] })
    expect(text(m)).not.toMatch(/обращались|неточн|пропущен/) // счёта промахов в разборе нет
  })
  it('«картинка»-итог: звёзды, что сказано, части фразы, счётчики, XP и билет — всё в одной карточке', () => {
    const log = [{ who: 'you', kind: 'intent', text: 'a pizza please', turn: 'order' }, { who: 'you', kind: 'none', text: 'banana', turn: 'size' }, { who: 'you', kind: 'intent', text: 'large', turn: 'size' }, { who: 'you', kind: 'help', turn: 'size' }]
    const sum = summary({ stars: { count: 2, total: 3 }, targetHits: [{ role: 'target', help: 2 }] })
    const d = reportData({ stats: stats(log, sum), summary: sum, reward: { awarded: 12, ticket: { ok: true, clean: true } }, finalTicket: { moduleId: 'M' }, dialog: MIKAFE })
    expect(d).toMatchObject({ title: MIKAFE.title, stars: { count: 2, total: 3 }, said: ['a pizza please', 'large'], helps: 1, unclear: 1, xp: 12 })
    expect(d.goals.map(g => g.state)).toEqual(['helped', 'missed'])
    expect(d.ticket.text).toMatch(/Чистый финал/)
    expect(reportData({ stats: stats(), summary: summary(), dialog: MIKAFE }).ticket).toBeNull()
  })
  it('замечание на следующий раз — ОДНО, самое важное; есть замечание — строки про фразу нет', () => {
    const log = [{ who: 'you', kind: 'near', text: 'x', missed: [], turn: 'both' }, { who: 'you', kind: 'none', turn: 'size' }]
    const m = outro({ stats: stats(log, summary({ assisted: [{ turn: 'both', forced: true }], omitted: [{ turn: 'order', words: ['a'] }] })) })
    expect(m.filter(x => x.kind === 'text')).toHaveLength(1)
    expect(m.find(x => x.id === 'note').text).toMatch(/про твою фразу: тут фразу целиком дал я/)
  })
  it('неточно: что сказали и чего не хватило; не расслышала; пропущено; артикль', () => {
    const t = text(outro({ stats: stats([{ who: 'you', kind: 'near', text: "I'm try to please both", missed: ['trying'], turn: 'both' }]) }))
    expect(t).toMatch(/вышло «I'm try to please both», не хватило: trying/)
    expect(text(outro({ stats: stats([{ who: 'you', kind: 'none', turn: 'size' }, { who: 'you', kind: 'silence', turn: 'size' }]) }))).toMatch(/Мия переспрашивала 2 раза, так бывает и в жизни/)
    expect(text(outro({ stats: stats([], summary({ omitted: [{ turn: 'order', words: ['a'] }] })) }))).toMatch(/слово «a» \(артикль\)/)
    const sk = outro({ stats: stats([], summary({ assisted: [{ turn: 'both', forced: true }], targetHits: [{ role: 'transfer', help: 0 }], omitted: [{ turn: 'order', words: ['a'] }] })) })
    expect(text(sk)).toMatch(/про твою фразу: тут фразу целиком дал я/)
    expect(sk.find(x => x.kind === 'report').data.goals[0].state).toBe('missed')
    expect(text(sk)).not.toMatch(/плохо|ошиб/)
    expect(sk.at(-1).lines[0]).toBe(OUTRO_VOICE.assisted)
  })
  it('с подсказкой — кружок «helped»; не финал модуля — билета нет; сбой сети — честная строка', () => {
    const m = outro({ stats: stats([{ who: 'you', kind: 'help', turn: 'both' }]), reward: { awarded: 0, ticket: null, failed: true }, finalTicket: null })
    expect(m.at(-1).lines[0]).toBe(OUTRO_VOICE.helped)
    expect(m.find(x => x.id === 'ticket')).toBeUndefined()
    expect(m.find(x => x.id === 'fail').text).toMatch(/не дошли/)
  })
  it('сообщения короткие: текст ≤ 120 знаков; озвучиваемое без . ! … —', () => {
    const m = outro({ stats: stats([{ who: 'you', kind: 'help', turn: 'both' }, { who: 'you', kind: 'near', text: 'x', missed: ['a', 'b'], turn: 'order' }]) })
    for (const x of m.filter(y => y.kind === 'text')) expect(x.text.length).toBeLessThanOrEqual(120)
    for (const x of m.filter(y => y.kind === 'voice')) expect(x.text).not.toMatch(/[.!…—–]/)
  })
})
