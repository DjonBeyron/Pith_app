import { describe, it, expect } from 'vitest'
import { lineState, introSubs } from './useIntroSound.js'
import { feedSceneVoice } from '../../feed/scene/useFeedSceneVoice.js'

// Слайд Пита: когда показывать субтитр и когда сцену считать «слышимой». Правило владельца: звук идёт — текста нет; звука нет по ЛЮБОЙ
// причине (выключен, браузер не дал, файл не завёлся, опаздывает) — реплика идёт субтитром. Пит не стоит молча без текста.
const ZERO = { index: 0, run: 0, anchor: 0, heard: false, mode: 'timer', status: 'idle' }
const ev = (o = {}) => ({ status: 'playing', index: 0, run: 1, anchor: 0, mode: 'audio', ...o })

describe('lineState — слышна ли текущая реплика', () => {
  it('новый запуск реплики — ещё не слышно; якорь вырос (файл зазвучал) — слышно', () => {
    const a = lineState(ZERO, ev())
    expect(a.heard).toBe(false)
    const b = lineState(a, ev({ anchor: 1 }))
    expect(b.heard).toBe(true)
    expect(lineState(b, ev({ anchor: 1 })), 'то же событие — тот же объект, лишнего рендера нет').toBe(b)
  })
  it('следующая реплика снова «не слышно», пока не зазвучит сама', () => {
    const heard = lineState(lineState(ZERO, ev()), ev({ anchor: 1 }))
    const next = lineState(heard, ev({ index: 1, run: 2, anchor: 1 }))
    expect(next).toMatchObject({ index: 1, heard: false })
  })
})

describe('introSubs — субтитр', () => {
  const st = lineState(lineState(ZERO, ev()), ev({ anchor: 1 }))
  it('реплика звучит — субтитра нет', () => expect(introSubs({ audible: true, lineVoiced: true, once: true, st, late: false })).toBe(false))
  it('звук выключен / реплика не озвучена — субтитр', () => {
    expect(introSubs({ audible: false, lineVoiced: true, once: false, st, late: false })).toBe(true)
    expect(introSubs({ audible: true, lineVoiced: false, once: true, st, late: false })).toBe(true)
  })
  it('файл реплики не завёлся (плеер ушёл на таймер) — субтитр, хотя звук включён', () => {
    expect(introSubs({ audible: true, lineVoiced: true, once: true, st: { ...st, mode: 'timer', heard: false }, late: false })).toBe(true)
  })
  it('звук опаздывает (не пошёл за LATE_MS) — субтитр; зазвучал — убран', () => {
    const waiting = lineState(ZERO, ev())
    expect(introSubs({ audible: true, lineVoiced: true, once: true, st: waiting, late: false })).toBe(false)
    expect(introSubs({ audible: true, lineVoiced: true, once: true, st: waiting, late: true })).toBe(true)
    expect(introSubs({ audible: true, lineVoiced: true, once: true, st: lineState(waiting, ev({ anchor: 1 })), late: true })).toBe(false)
  })
  it('сцена со звуком доиграла — текста нет, даже если последняя реплика шла субтитром', () => {
    expect(introSubs({ audible: true, lineVoiced: true, once: true, st: { ...st, status: 'ended', mode: 'timer' }, late: true })).toBe(false)
  })
})

describe('feedSceneVoice — звук ленты один на все слайды-сцены', () => {
  const spare = { tag: 'video' }
  it('вне iOS / аудио сцен открыто жестом на сцене: ничего не подставляется, чипа нет', () => {
    expect(feedSceneVoice({ active: true, soundOn: true, locked: false, spare: null })).toEqual({ own: null, blocked: false, audible: true })
  })
  it('iOS, звук включён на ролике: активный слайд-сцена берёт запасной элемент — чипа нет, реплика слышна', () => {
    expect(feedSceneVoice({ active: true, soundOn: true, locked: true, spare })).toEqual({ own: spare, blocked: false, audible: true })
  })
  it('сосед (не активный) элемент не берёт, но и чип ему не нужен', () => {
    expect(feedSceneVoice({ active: false, soundOn: true, locked: true, spare })).toEqual({ own: null, blocked: false, audible: true })
  })
  it('браузер отказал запасному элементу — только тогда чип поверх включённого звука', () => {
    expect(feedSceneVoice({ active: true, soundOn: true, locked: true, spare: null })).toEqual({ own: null, blocked: true, audible: false })
  })
  it('звук ленты выключен — это не «блокировка»: обычный чип выключенного звука', () => {
    expect(feedSceneVoice({ active: true, soundOn: false, locked: true, spare: null })).toMatchObject({ blocked: false, audible: false })
  })
})
