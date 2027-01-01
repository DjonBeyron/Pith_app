import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

vi.mock('../../../shared/api/appSettingsApi.js', () => ({ getAppSetting: vi.fn(async () => null), saveAppSetting: vi.fn(async (_k, v) => v) }))
vi.mock('../../pitrace/plan/racePlanSources.js', () => ({ loadPlanDeps: vi.fn(async () => ({})) }))
vi.mock('../../../shared/lib/wordAudio/wordAudioGenerate.js', () => ({ generateWordAudio: vi.fn() }))

import { introLadder } from '../../pitrace/intro/introLadder.js'
import { ladderPool, ladderNow, viewRows, checkRows, settingOfRows, rowsOfSetting, isDirty } from './ladderForm.js'
import { isOwn, ownVoice, ownError, addOwnRow, voiceJobs } from './ladderOwn.js'
import { dictLevel, poolWithDict, rowsWithDict, viewWithDict } from './ladderLevels.js'
import { buildCefr, baseForms, cefrLevel } from './cefr/cefrLookup.js'
import { loadCefr, CEFR_CREDIT } from './cefr/loadCefr.js'
import LadderRows from './LadderRows.jsx'
import LadderVoice from './LadderVoice.jsx'
import LadderOwnAdd from './LadderOwnAdd.jsx'

// Свои слова лесенки (нет в модулях) и словарь уровней в форме «Лесенка первой игры».
const OWN = [['cat', 'кот'], ['dog', 'собака'], ['house', 'дом'], ['window', 'окно'], ['weather', 'погода'], ['journey', 'поездка']]
const rows = OWN.map(([word, translation]) => ({ word, translation, level: 'A1', moduleId: null }))
const lib = new Map(OWN.flatMap(([w, t]) => [[w, { url: `u/${w}` }], [`ru:${t}`, { url: `u/ru-${w}` }]]))
const noModules = { curricula: [], lessons: [], wordAudio: lib, errors: [] }

describe('своё слово: проверка перед добавлением', () => {
  const ok = { word: 'Purpose', translation: 'цель', level: 'B2' }
  it('годное слово добавляется: ключ слова, чистый перевод, уровень, без модуля', () => {
    expect(ownError(ok, rows)).toBeNull()
    expect(addOwnRow(rows, ok).at(-1)).toEqual({ word: 'purpose', level: 'B2', moduleId: null, translation: 'цель' })
  })
  it('ошибки простыми словами — и список не меняется', () => {
    expect(ownError({ ...ok, word: '' }, rows)).toMatch(/Напиши слово/)
    expect(ownError({ ...ok, word: 'цель' }, rows)).toMatch(/латинскими/)
    expect(ownError({ ...ok, word: 'the' }, rows)).toMatch(/служебное/)
    expect(ownError({ ...ok, translation: ' ' }, rows)).toMatch(/Напиши перевод/)
    expect(ownError({ ...ok, translation: 'goal' }, rows)).toMatch(/по-русски/)
    expect(ownError({ ...ok, word: 'Cat' }, rows)).toMatch(/уже есть/)
    expect(ownError({ ...ok, level: null }, rows)).toMatch(/Выбери уровень/)
    expect(ownError(ok, [...rows, ...Array.from({ length: 15 - rows.length }, (_, i) => ({ word: `a${i}` }))])).toMatch(/уже 15 слов/)
    expect(addOwnRow(rows, { ...ok, level: null })).toBe(rows)
  })
})

describe('своё слово в списке формы', () => {
  it('озвучено — годится; видно, что своё, и есть что послушать', () => {
    const v = viewRows(rows, [], lib)
    expect(v[0]).toMatchObject({ own: true, translation: 'кот', why: null }); expect(v[0].voice.word.url).toBe('u/cat'); expect(v[0].voice.ru.url).toBe('u/ru-cat')
    expect(checkRows(rows, [], lib).block).toBeNull()
  })
  it('не озвучено — не годится, сказано, чего не хватает, и сохранить нельзя', () => {
    const part = new Map(lib); part.delete('ru:кот'); part.delete('dog'); part.delete('house'); part.delete('ru:дом')
    const v = viewRows(rows, [], part)
    expect(v[0].why).toMatch(/перевод не озвучен голосом Пита/); expect(v[1].why).toMatch(/слово не озвучено/); expect(v[2].why).toMatch(/ни слово, ни перевод/)
    expect(checkRows(rows, [], part).block).toMatch(/cat, dog, house/)
  })
  it('что осталось озвучить: слово и перевод отдельно, только недостающее, только у своих слов', () => {
    const part = new Map(lib); part.delete('ru:кот'); part.delete('dog'); part.delete('ru:собака')
    expect(voiceJobs([...rows, { word: 'meet', level: 'A1', moduleId: 'm1' }], part)).toEqual([{ word: 'cat', key: 'ru:кот', text: 'кот' }, { word: 'dog', key: 'dog', text: 'dog' }, { word: 'dog', key: 'ru:собака', text: 'собака' }])
    expect(voiceJobs(rows, lib)).toEqual([]); expect(isOwn(rows[0])).toBe(true); expect(isOwn({ word: 'meet' })).toBe(false)
    expect(ownVoice(rows[0], null).word).toEqual({ key: 'cat', text: 'cat', url: null })
  })
  it('сохранили → прочитали → игра: свои слова на месте и игра идёт по ним без единого модуля', () => {
    const setting = JSON.parse(JSON.stringify(settingOfRows(rows)))
    expect(rowsOfSetting(setting)).toEqual(rows)
    expect(introLadder(noModules, setting)).toMatchObject({ ok: true, source: 'setting' })
    const now = ladderNow(noModules, setting, ladderPool(noModules))
    expect(now.words.map(w => [w.word, w.own])).toEqual(OWN.map(([w]) => [w, true]))
    expect(isDirty(rows.map((r, i) => (i ? r : { ...r, translation: 'кошка' })), rows)).toBe(true) // смена перевода — это изменение
  })
})

describe('словарь уровней CEFR-J', () => {
  const map = buildCefr({ A1: 'meet|cat|study|make|run|stop|glass', A2: 'journey', B1: 'abandon', B2: 'purpose' })
  it('слово и его формы: meets, meeting, studies, studied, making, running, stopped, cat\'s, glasses', () => {
    for (const [w, base] of [['meet', 'meet'], ['Meets', 'meet'], ['meeting', 'meet'], ['studies', 'study'], ['studied', 'study'], ['making', 'make'], ['running', 'run'], ['stopped', 'stop'], ["cat's", 'cat'], ['glasses', 'glass']]) expect(cefrLevel(w, map), w).toEqual({ level: 'A1', base })
    expect(baseForms('meeting')).toEqual(['meeting', 'meet', 'meete'])
  })
  it('нет в словаре, кириллица, словарь не загружен — null', () => {
    expect(cefrLevel('zzzqq', map)).toBeNull(); expect(cefrLevel('кот', map)).toBeNull(); expect(cefrLevel('meet', null)).toBeNull(); expect(dictLevel('meet', null)).toBeNull()
  })
  it('настоящий словарь грузится и знает обычные слова; уровни только A1–B2', async () => {
    const real = await loadCefr()
    expect(real.size).toBeGreaterThan(6000)
    expect(['cat', 'journey', 'purpose', 'abandon'].map(w => real.get(w))).toEqual(['A1', 'A2', 'A2', 'B1'])
    expect(new Set(real.values())).toEqual(new Set(['A1', 'A2', 'B1', 'B2']))
    expect(CEFR_CREDIT).toMatch(/CEFR-J Wordlist.*Tono/)
  })
  it('подсказка в форме: словарь главнее сложности фразы; нет в словаре — прежняя подсказка', () => {
    const pool = poolWithDict([{ word: 'purpose', level: 'A1' }, { word: 'zzzqq', level: 'A2' }], map)
    expect(pool.map(p => [p.level, p.dict])).toEqual([['B2', 'B2'], ['A2', null]])
    expect(rowsWithDict([{ word: 'journey', level: 'A1' }, { word: 'zzzqq', level: 'B1' }], map).map(r => r.level)).toEqual(['A2', 'B1'])
    expect(viewWithDict([{ word: 'abandon', level: 'A1' }], map)[0].dict).toBe('B1')
    expect(poolWithDict([{ word: 'purpose', level: 'A1' }], null)[0]).toMatchObject({ level: 'A1', dict: null })
  })
})

describe('рендер', () => {
  const voice = { busy: null, progress: { done: 0, total: 0 }, errors: {}, voice: () => {}, play: () => {}, lib }
  it('своё слово в списке: значок «🔊 ✓» и одна кнопка «послушать»; под «Изменить» — «своё», слово и перевод отдельно, подсказка словаря', () => {
    const view = viewWithDict(viewRows(rows.slice(0, 1), [], lib), buildCefr({ A1: 'cat' }))
    const shut = renderToStaticMarkup(<LadderRows view={view} edit={() => {}} voice={voice} />)
    expect(shut).toContain('ldIconPlay'); expect(shut).toContain('data-voiced="1"'); expect(shut).toContain('aria-label="Послушать cat"'); expect(shut).not.toContain('Послушать слово cat')
    const html = renderToStaticMarkup(<LadderRows view={view} edit={() => {}} voice={voice} initialOpen="cat" />)
    expect(html).toContain('class="ldOwn">своё<'); expect(html).toContain('aria-label="Послушать слово cat"'); expect(html).toContain('aria-label="Послушать перевод cat"')
    expect(html).toContain('озвучено'); expect(html).not.toContain('aria-label="Озвучить cat"'); expect(html).toContain('по словарю: A1')
  })
  it('не озвучено: в строке «нет звука» без красной рамки (это шаг 2); под «Изменить» — что отсутствует и «Озвучить»; ошибка видна у слова', () => {
    const part = new Map(lib); part.delete('ru:кот')
    const view = viewRows(rows.slice(0, 1), [], part), row = view[0]
    const shut = renderToStaticMarkup(<LadderRows view={view} edit={() => {}} voice={{ ...voice, lib: part }} />)
    expect(shut).toContain('class="ldMute">без звука<'); expect(shut).not.toContain('aria-label="Послушать cat"'); expect(shut).toContain('data-voiced="0"'); expect(shut).not.toContain('ldRowBad'); expect(shut).not.toContain('Не годится')
    const html = renderToStaticMarkup(<LadderVoice row={row} voice={voice} />)
    expect(html).toContain('перевод: нет'); expect(html).toContain('aria-label="Озвучить cat"'); expect(html).toContain('data-voiced="0"')
    expect(renderToStaticMarkup(<LadderVoice row={row} voice={{ ...voice, busy: 'cat' }} />)).toContain('Озвучиваю…')
    expect(renderToStaticMarkup(<LadderRows view={view} edit={() => {}} voice={{ ...voice, lib: part, errors: { cat: 'закончились кредиты' } }} />)).toContain('Не получилось озвучить: Закончились кредиты ElevenLabs.')
  })
  it('слово не из словаря — «в словаре уровней нет»; у слова модуля озвучки-кнопок нет', () => {
    const html = renderToStaticMarkup(<LadderRows view={[{ word: 'zzzqq', translation: 'x', level: 'A2', moduleTitle: 'Ph', why: null, own: false, voice: null, dict: null }]} edit={() => {}} voice={voice} initialOpen="zzzqq" />)
    expect(html).toContain('в словаре уровней нет'); expect(html).not.toContain('ldVoice'); expect(html).not.toContain('ldOwn')
  })
  it('«+ Своё слово» закрыто кнопкой', () => expect(renderToStaticMarkup(<LadderOwnAdd rows={rows} edit={() => {}} cefr={null} />)).toContain('+ Своё слово'))
})

describe('сторожа', () => {
  const read = p => readFileSync(new URL(p, import.meta.url), 'utf8')
  it('словарь подключается только ленивым импортом и только из админки (в приложение ученика не попадает)', () => {
    expect(read('./cefr/loadCefr.js')).toContain("import('./cefrj-words.json')")
    const root = new URL('../../../', import.meta.url).pathname, hits = []
    const walk = dir => { for (const n of readdirSync(dir)) { const p = join(dir, n); if (statSync(p).isDirectory()) walk(p); else if (/\.(jsx?|mjs)$/.test(n) && !/\.test\./.test(n) && /cefrj-words|loadCefr|cefrLookup|useCefr/.test(readFileSync(p, 'utf8'))) hits.push(p.slice(root.length)) } }
    walk(root)
    expect(hits.every(p => p.startsWith('features/admin/ladder/')), hits.join(', ')).toBe(true)
  })
  it('озвучка своих слов — общий путь библиотеки слов; источник словаря указан под формой', () => {
    expect(read('./useLadderVoice.js')).toContain("import { generateWordAudio } from '../../../shared/lib/wordAudio/wordAudioGenerate.js'")
    expect(read('./LadderMore.jsx')).toContain('{CEFR_CREDIT}')
  })
})

describe('готовый набор лесенки', () => {
  it('15 разных слов, годных как свои, уровни по возрастанию и совпадают со словарём, есть B2', async () => {
    const { LADDER_PRESET, presetRows } = await import('./ladderPreset.js')
    const { ownError } = await import('./ladderOwn.js')
    const { cefrLevel, buildCefr } = await import('./cefr/cefrLookup.js')
    const dict = buildCefr((await import('./cefr/cefrj-words.json')).default)
    const rows = presetRows(), order = ['A0', 'A1', 'A2', 'B1', 'B2'] // A0 — ступень «с нуля»: самые простые слова уровня A1
    expect(rows).toHaveLength(15)
    expect(new Set(rows.map(r => r.word)).size).toBe(15)
    expect(new Set(rows.map(r => r.translation)).size).toBe(15)
    for (const l of order) expect(rows.filter(r => r.level === l)).toHaveLength(3) // по три слова на уровень
    LADDER_PRESET.forEach((d, i) => expect(ownError(d, rows.slice(0, i))).toBe(null))
    const lv = rows.map(r => order.indexOf(r.level))
    expect(lv).toEqual([...lv].sort((a, b) => a - b))
    expect(rows.some(r => r.level === 'B2')).toBe(true)
    LADDER_PRESET.forEach(d => expect(cefrLevel(d.word, dict)?.level).toBe(d.level === 'A0' ? 'A1' : d.level))
  })
})
