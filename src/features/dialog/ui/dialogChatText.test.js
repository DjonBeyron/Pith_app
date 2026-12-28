import { describe, it, expect } from 'vitest'
import { introMessages, outroMessages, backMessage, reportData, goLabel, goMessage, chatVoiceLines, OUTRO_VOICE, INTRO_LINES, INTRO_REHEARSE, askText, rulesStarsText, TICKET_TEXT, OUTRO_TEXT } from './dialogChatText.js'
import { buildStats } from './dialogStats.js'
import { MIKAFE } from '../engine/mikafeSample.js'

const summary = (over = {}) => ({ lights: { used: 0, left: 3, ticketOk: true, clean: true }, targetHits: [{ role: 'target', help: 0 }, { role: 'transfer', help: 0 }], assisted: [], omitted: [], note: null, ...over })
const stats = (log = [], sum = summary()) => buildStats(log, sum, MIKAFE)
const outro = (o = {}) => outroMessages({ stats: stats(), summary: summary(), dialog: MIKAFE, ...o })
const text = m => m.map(x => x.text).join(' | ')

describe('introMessages: диалог перед кафе', () => {
  const m = introMessages(MIKAFE)
  it('видео-кружок Пита и текст с правилами звёзд; голосового с правилами нет', () => {
    expect(m.map(x => x.kind)).toEqual(['circle', 'text'])
    expect(m[0].lines.length).toBeGreaterThanOrEqual(2)
  })
  it('по правилам уроков: текст короткий (≈120 знаков); без родовых форм', () => {
    for (const x of m.filter(y => y.kind === 'text')) expect(x.text.length).toBeLessThanOrEqual(130)
    expect(text(m)).not.toMatch(/застрял|сказал|позвал/i)
  })
  it('озвучиваемое — без точек, многоточий, восклицательных знаков и тире', () => {
    for (const t of chatVoiceLines(MIKAFE)) expect(t).not.toMatch(/[.!…—–]/)
  })
  it('правила звёзд: три звезды через задание, без слов фразы модуля и родовых форм', () => {
    const t = rulesStarsText(MIKAFE)
    expect(t).not.toMatch(/⭐/)
    expect(t).toMatch(/в кафе.*большую пиццу.*двумя начинками/)
    expect(t).not.toMatch(/both|trying|сказал|справил/i)
    expect(rulesStarsText({ turns: [] })).toMatch(/главную фразу модуля/)
    expect(rulesStarsText({ scene: { brief: { steps: [{ ru: 'а' }] } } })).toMatch(/как я прошу/)
  })
  it('билет — вторым сообщением следом и только когда финал его даёт; повторный визит — без билета', () => {
    const t = introMessages(MIKAFE, { ticket: true })
    expect(t.map(x => x.id)).toEqual(['hi', 'rulesStars', 'ticket', ...(t.length > 3 ? ['ask'] : [])])
    expect(t[2]).toMatchObject({ text: TICKET_TEXT })
    expect(TICKET_TEXT).toMatch(/золотой билет.*до конца.*с подсказками.*один раз/)
    const again = introMessages({ ...MIKAFE, visit: 2, visitIntro: undefined }, { ticket: true })
    expect(again.map(x => x.id)).toContain('rulesStars')
    expect(again.map(x => x.id)).not.toContain('ticket')
  })
  it('свои сообщения автора: правила и билет — после первого кружка; своя схема правил или свой текст со звёздами — не дублируем', () => {
    const ids = (intro, o) => introMessages({ intro }, o).map(x => x.id)
    expect(ids([{ kind: 'circle', lines: ['а'] }, 'б'])).toEqual(['i0', 'rulesStars', 'i1'])
    expect(ids([{ kind: 'circle', lines: ['а'] }, { kind: 'rules' }], { ticket: true })).toEqual(['i0', 'i1', 'ticket'])
    expect(ids([{ kind: 'circle', lines: ['а'] }, 'три ⭐'])).toEqual(['i0', 'i1'])
    expect(ids(['б'])).toEqual(['i0', 'rulesStars'])
  })
  it('брифинг сценария и свои сообщения автора', () => {
    expect(goMessage(MIKAFE)).toEqual({ id: 'go', kind: 'go', title: 'Отправиться в Микафе', text: MIKAFE.scene.brief.ru }) // задание — на карточке перехода в сцену
    expect(introMessages({ intro: ['Привет', { text: 'Ещё', tone: 'ok' }] })).toEqual([{ id: 'i0', kind: 'text', text: 'Привет' }, { id: 'i1', kind: 'text', text: 'Ещё', tone: 'ok' }, expect.objectContaining({ id: 'rulesStars' })]) // кружка нет — правила в конце
  })
  it('кнопка: кафе, своя подпись, запасная', () => {
    expect(goLabel(MIKAFE)).toBe('Отправиться в Микафе')
    expect(goLabel({ scene: { place: 'cafe' } })).toBe('Отправиться в кафе')
    expect(goLabel({ scene: { go: 'Войти' } })).toBe('Войти')
    expect(goLabel({})).toBe('Начать сценку')
  })
  it('голосовые строки чата: кружок целиком, голосовое «вернулись» и три кружка в конце (заключение + прощание одним текстом)', () => {
    const lines = chatVoiceLines(MIKAFE)
    expect(lines).toEqual([MIKAFE.texts.hello.join(', ').replace('?,', '?'), OUTRO_TEXT.back, ...Object.values(OUTRO_VOICE).map(v => `${v}, ${OUTRO_TEXT.bye}`)])
  })
  it('кружок начинается не с приветствия, а с похвалы за модуль (это его конец), дальше — нужда и задача', () => {
    expect(m[0].lines).toEqual(MIKAFE.texts.hello)
    expect(introMessages({ turns: [] })[0].lines).toEqual(INTRO_LINES) // без своего вступления — нейтральный текст
    expect(INTRO_LINES.join(' ')).not.toMatch(/привет/i)
    expect(INTRO_LINES[0]).toMatch(/модуль почти позади/)
  })
  it('есть репетиция — кружок зовёт на неё, следом короткий вопрос текстом (выбор — панелью внизу)', () => {
    const withLesson = introMessages({ ...MIKAFE, lesson: { steps: [{ pills: [{ en: 'Hi', ru: 'привет' }] }] } })
    expect(withLesson.map(x => x.kind)).toEqual(['circle', 'text', 'text'])
    expect(withLesson[0].lines.at(-1)).toBe(INTRO_REHEARSE)
    expect(withLesson[2].text).toBe('порепетируем или сразу в кафе?')
    expect(askText(MIKAFE).length).toBeLessThanOrEqual(40)
  })
})

describe('outroMessages: разбор по настоящей статистике', () => {
  it('состав разбора: голосовое «вернулись» без текста → «картинка»-итог → кружок, и всё (владелец 2026-12-19)', () => {
    const m = outro({ reward: { awarded: 12, ticket: { ok: true, clean: true } }, finalTicket: { moduleId: 'M' } })
    expect(m.map(x => x.id)).toEqual(['back', 'order', 'report', 'closing'])
    expect(m.map(x => x.kind)).toEqual(['voice', 'text', 'report', 'circle'])
    expect(m[0]).toEqual(backMessage(MIKAFE))
    expect(m[0]).toMatchObject({ bare: true, text: 'ну вот мы и вернулись, я всё записал, смотри, как прошло' }) // bare — расшифровки у голосового нет: только плеер
    expect(m.at(-1)).toEqual({ id: 'closing', kind: 'circle', lines: [OUTRO_VOICE.clean, 'ты молодец, до встречи'] })
  })
  it('есть звёзды — перед «картинкой» Пит говорит текстом, сколько и почему (владелец 2026-12-23)', () => {
    const m = outro({ summary: summary({ stars: { list: [true, true, false], count: 2, total: 3 } }) })
    expect(m.map(x => x.id)).toEqual(['back', 'order', 'stars', 'report', 'closing'])
    expect(m[2]).toMatchObject({ kind: 'text', text: expect.stringMatching(/^⭐⭐☆ Две из трёх/) })
  })
  it('из текстов в разборе только рассказ о заказе (и звёзды): ни замечания, ни слова о фразе', () => {
    const wish = { ...MIKAFE, wish: { intents: ['both'] } }
    const cases = [
      outroMessages({ stats: stats(), summary: { ...summary(), got: ['hi', 'both'] }, dialog: wish }),
      outroMessages({ stats: stats(), summary: { ...summary(), got: ['hi', 'cheese'] }, dialog: wish }),
      outro({ stats: stats([{ who: 'you', kind: 'near', text: "I'm try to please both", missed: ['trying'], turn: 'both' }]) }),
      outro({ stats: stats([{ who: 'you', kind: 'none', turn: 'size' }, { who: 'you', kind: 'silence', turn: 'size' }]) }),
      outro({ stats: stats([], summary({ omitted: [{ turn: 'order', words: ['a'] }] })) }),
      outro({ stats: stats([], summary({ assisted: [{ turn: 'both', forced: true }], targetHits: [{ role: 'transfer', help: 0 }] })) }),
    ]
    for (const m of cases) {
      expect(m.map(x => x.kind)).toEqual(['voice', 'text', 'report', 'circle'])
      expect(m.some(x => ['wish', 'note', 'goal'].includes(x.id))).toBe(false)
    }
  })
  it('«картинка»-итог: звёзды, что сказано, части фразы, счётчики, XP — всё в одной карточке; про билет ни слова', () => {
    const log = [{ who: 'you', kind: 'intent', text: 'a pizza please', turn: 'order' }, { who: 'you', kind: 'none', text: 'banana', turn: 'size' }, { who: 'you', kind: 'intent', text: 'large', turn: 'size' }, { who: 'you', kind: 'help', turn: 'size' }]
    const sum = summary({ stars: { count: 2, total: 3 }, targetHits: [{ role: 'target', help: 2 }] })
    const d = reportData({ stats: stats(log, sum), summary: sum, reward: { awarded: 12, ticket: { ok: true, clean: true } }, finalTicket: { moduleId: 'M' }, dialog: MIKAFE })
    expect(d).toMatchObject({ title: MIKAFE.title, stars: { count: 2, total: 3 }, said: ['a pizza please', 'large'], helps: 1, unclear: 1, xp: 12 })
    expect(d.goals.map(g => g.state)).toEqual(['helped', 'missed'])
    expect('ticket' in d).toBe(false) // про билет в сводке не говорим (владелец 2026-12-19)
  })
  it('кружок в конце — по статистике: образец целиком → «assisted», подсказка → «helped»; цель в «картинке» честная', () => {
    const sk = outro({ stats: stats([], summary({ assisted: [{ turn: 'both', forced: true }], targetHits: [{ role: 'transfer', help: 0 }], omitted: [{ turn: 'order', words: ['a'] }] })) })
    expect(sk.find(x => x.kind === 'report').data.goals[0].state).toBe('missed')
    expect(sk.at(-1).lines[0]).toBe(OUTRO_VOICE.assisted)
    expect(outro({ stats: stats([{ who: 'you', kind: 'help', turn: 'both' }]) }).at(-1).lines[0]).toBe(OUTRO_VOICE.helped)
  })
  it('сбой сети — единственная строка текстом, служебная: перед кружком; не финал модуля — билета нет', () => {
    const m = outro({ stats: stats([{ who: 'you', kind: 'help', turn: 'both' }]), reward: { awarded: 0, ticket: null, failed: true }, finalTicket: null })
    expect(m.map(x => x.id)).toEqual(['back', 'order', 'report', 'fail', 'closing'])
    expect(m.find(x => x.id === 'ticket')).toBeUndefined()
    expect(m.find(x => x.id === 'fail')).toMatchObject({ kind: 'text', tone: 'muted' })
    expect(m.find(x => x.id === 'fail').text).toMatch(/не дошли/)
    expect(m.find(x => x.id === 'fail').text.length).toBeLessThanOrEqual(130)
  })
  it('озвучиваемое без . ! … —', () => {
    const m = outro({ stats: stats([{ who: 'you', kind: 'help', turn: 'both' }, { who: 'you', kind: 'near', text: 'x', missed: ['a', 'b'], turn: 'order' }]) })
    for (const x of m.filter(y => y.kind === 'voice')) expect(x.text).not.toMatch(/[.!…—–]/)
    for (const x of m.filter(y => y.kind === 'circle')) for (const l of x.lines) expect(l).not.toMatch(/[.!…—–]/)
  })
})
