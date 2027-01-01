import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'

vi.mock('../../../shared/api/appSettingsApi.js', () => ({ getAppSetting: vi.fn(async () => null), saveAppSetting: vi.fn(async (_k, v) => v) }))
vi.mock('../../pitrace/plan/racePlanSources.js', () => ({ loadPlanDeps: vi.fn(async () => ({})) }))

import { introLadder } from '../../pitrace/intro/introLadder.js'
import { EMPTY_SETTING, ladderPool, ladderNow, rowsOfSetting, rowsOfAuto, settingOfRows, viewRows, checkRows, moveRow, removeRow, setRowLevel, addRow, searchPool, isDirty } from './ladderForm.js'
import LadderRows from './LadderRows.jsx'
import LadderPicker from './LadderPicker.jsx'

// Форма «Лесенка первой игры» (Админ → «Запуск»): чистая логика и рендер строк. Данные — как у игры: модули, уроки, озвучка.
const WORDS = ['meet', 'nice', 'thank', 'where', 'good', 'morning', 'later', 'water', 'window', 'travel']
const mod = (i, w, extra = {}) => ({ id: `m${i}`, title: `Phrase ${i} with ${w}`, published: true, created_at: `2026-01-0${(i % 9) + 1}`, difficulty_admin: (i % 3) + 1, lesson_ids: [`s${i}`, `l-${w}`, `f${i}`], word_translations: [{ w, t: `пер-${w}` }], ...extra })
const curricula = [
  ...WORDS.map((w, i) => mod(i, w)),
  mod(20, 'silent'),                                   // перевод не озвучен
  mod(21, 'mute'),                                     // не озвучено ничего
  mod(22, 'naked', { word_translations: [] }),         // нет перевода
  mod(23, 'the'),                                      // служебное
  mod(24, 'draft', { published: false }),              // модуль не опубликован
]
const lessons = [...WORDS, 'silent', 'mute', 'naked', 'the', 'draft'].map(w => ({ id: `l-${w}`, title: w }))
const wordAudio = new Map([...WORDS.flatMap(w => [[w, { url: 'u' }], [`ru:пер-${w}`, { url: 'u' }]]), ['silent', { url: 'u' }], ['the', { url: 'u' }], ['ru:пер-the', { url: 'u' }]])
const deps = { curricula, lessons, wordAudio, errors: [] }
const pool = ladderPool(deps)
const rows = n => Array.from({ length: n }, (_, i) => ({ word: WORDS[i] ?? `extra${i}`, level: 'A1', moduleId: null })) // слов в данных 10, дальше — выдуманные (для проверок потолка)

describe('слова для выбора (ladderPool)', () => {
  const by = w => pool.find(p => p.word === w)
  it('годное слово: перевод, фраза, предлагаемый уровень по сложности модуля, причины нет', () => {
    expect(by('meet')).toMatchObject({ translation: 'пер-meet', moduleTitle: 'Phrase 0 with meet', level: 'A1', why: null })
    expect(by('nice').level).toBe('A2'); expect(by('thank').level).toBe('B1')
  })
  it('негодные — с причиной простыми словами: что именно не озвучено, нет перевода, служебное', () => {
    expect(by('silent').why).toBe('перевод не озвучен голосом Пита')
    expect(by('mute').why).toBe('не озвучены ни слово, ни перевод')
    expect(by('naked').why).toMatch(/нет перевода/)
    expect(by('the').why).toMatch(/служебное/)
  })
  it('слов неопубликованных модулей в списке нет', () => expect(by('draft')).toBeUndefined())
})

describe('что игра возьмёт сейчас (ladderNow) — тем же кодом, что игра', () => {
  it('настройки нет — автоподбор, с пометкой', () => {
    const now = ladderNow(deps, null, pool)
    expect(now).toMatchObject({ ok: true, source: 'auto', hasSetting: false })
    expect(now.words.map(w => w.word)).toEqual(introLadder(deps, null).ladder.map(w => w.text))
    expect(now.words[0].moduleTitle).toMatch(/^Phrase/)
  })
  it('своя годная лесенка — она, в своём порядке и со своими уровнями', () => {
    const setting = settingOfRows([...rows(6).reverse()].map((r, i) => ({ ...r, level: i === 5 ? 'B2' : 'A2' })))
    const now = ladderNow(deps, setting, pool)
    expect(now.source).toBe('setting'); expect(now.words.map(w => w.word)).toEqual(['morning', 'good', 'where', 'thank', 'nice', 'meet']); expect(now.words[5].level).toBe('B2')
  })
  it('в своей лесенке годных меньше шести — игра берёт автоподбор, форма это видит', () => {
    const now = ladderNow(deps, settingOfRows([...rows(5), { word: 'mute', level: 'A1' }]), pool)
    expect(now).toMatchObject({ source: 'auto', hasSetting: true }); expect(now.dropped.map(d => d.word)).toEqual(['mute'])
  })
  it('«своей лесенки нет» (пустая настройка после «Вернуть автоподбор») — снова автоподбор', () => expect(ladderNow(deps, EMPTY_SETTING, pool)).toMatchObject({ source: 'auto', hasSetting: false }))
  it('данные не загрузились — не ok', () => expect(ladderNow({ errors: ['curricula: сеть'] }, null)).toMatchObject({ ok: false, why: 'offline' }))
})

describe('строки формы', () => {
  it('автоподбор за основу — те же слова и уровни, что взяла бы игра', () => {
    const auto = introLadder(deps, null).ladder
    expect(rowsOfAuto(deps).map(r => [r.word, r.level])).toEqual(auto.map(w => [w.text, w.level]))
  })
  it('сохранили → прочитали: тот же список; игра берёт именно его', () => {
    const list = rows(7).map((r, i) => ({ ...r, level: ['A1', 'A1', 'A2', 'A2', 'B1', 'B1', 'B2'][i] }))
    const setting = JSON.parse(JSON.stringify(settingOfRows(list)))
    expect(rowsOfSetting(setting).map(r => [r.word, r.level])).toEqual(list.map(r => [r.word, r.level]))
    expect(introLadder(deps, setting)).toMatchObject({ ok: true, source: 'setting' })
    expect(introLadder(deps, setting).ladder.map(w => [w.text, w.level])).toEqual(list.map(r => [r.word, r.level]))
  })
  it('viewRows: перевод и фраза; негодное, неизвестное и повтор перевода — с причиной', () => {
    const twin = { curricula: [...curricula, mod(30, 'hello', { word_translations: [{ w: 'hello', t: 'пер-meet' }] })], lessons: [...lessons, { id: 'l-hello', title: 'hello' }], wordAudio: new Map([...wordAudio, ['hello', { url: 'u' }]]), errors: [] }
    const v = viewRows([{ word: 'meet', level: 'A1' }, { word: 'hello', level: 'A1' }, { word: 'silent', level: 'A1' }, { word: 'ghost', level: 'A1' }], ladderPool(twin))
    expect(v[0]).toMatchObject({ translation: 'пер-meet', why: null })
    expect(v[1].why).toMatch(/такой перевод уже есть/); expect(v[2].why).toBe('перевод не озвучен голосом Пита'); expect(v[3].why).toMatch(/нет в опубликованных/)
  })
  it('вверх / вниз, убрать, уровень — новый массив, края не двигаются', () => {
    const r = rows(3)
    expect(moveRow(r, 0, 1).map(x => x.word)).toEqual(['nice', 'meet', 'thank']); expect(moveRow(r, 2, -1).map(x => x.word)).toEqual(['meet', 'thank', 'nice'])
    expect(moveRow(r, 0, -1)).toBe(r); expect(moveRow(r, 2, 1)).toBe(r)
    expect(removeRow(r, 1).map(x => x.word)).toEqual(['meet', 'thank'])
    expect(setRowLevel(r, 1, 'B2')[1].level).toBe('B2'); expect(setRowLevel(r, 1, 'C1')).toBe(r); expect(r[1].level).toBe('A1')
  })
  it('добавить: годное — с предложенным уровнем; негодное, повтор и лишнее (тринадцатое) — нет', () => {
    const by = w => pool.find(p => p.word === w)
    expect(addRow(rows(2), by('thank')).at(-1)).toEqual({ word: 'thank', level: 'B1', moduleId: 'm2' })
    const r = rows(2)
    expect(addRow(r, by('silent'))).toBe(r); expect(addRow(r, by('meet'))).toBe(r); expect(addRow(rows(15), by('window'))).toHaveLength(15)
  })
  it('поиск: по слову, переводу и фразе; годные сверху; добавленные помечены', () => {
    expect(searchPool(pool, 'WAT').map(p => p.word)).toEqual(['water']); expect(searchPool(pool, 'пер-good').map(p => p.word)).toEqual(['good'])
    expect(searchPool(pool, 'phrase 2 with').map(p => p.word)).toEqual(['thank'])
    const all = searchPool(pool, '', rows(1))
    expect(all.find(p => p.word === 'meet').added).toBe(true); expect(all.findIndex(p => p.why)).toBe(WORDS.length); expect(all).toHaveLength(pool.length)
  })
  it('несохранённые изменения: порядок и уровень считаются', () => {
    expect(isDirty(rows(6), rows(6))).toBe(false); expect(isDirty(moveRow(rows(6), 0, 1), rows(6))).toBe(true); expect(isDirty(setRowLevel(rows(6), 0, 'B1'), rows(6))).toBe(true)
  })
})

describe('проверка перед сохранением (checkRows)', () => {
  const up = n => rows(n).map((r, i) => ({ ...r, level: ['A1', 'A1', 'A2', 'A2', 'B1', 'B1', 'B2', 'B2'][i] }))
  it('6–12 годных слов по возрастанию, есть B2 — можно, подсказка одна — про три слова на уровень', () => { const c = checkRows(up(8), pool); expect(c).toMatchObject({ count: 8, block: null }); expect(c.warnings).toHaveLength(1); expect(c.warnings[0]).toMatch(/по три слова на уровень.*A1, A2, B1, B2/) })
  it('меньше шести — нельзя, сказано, сколько добавить', () => expect(checkRows(up(4), pool).block).toMatch(/сейчас 4 — добавь ещё 2/))
  it('больше пятнадцати — нельзя', () => expect(checkRows([...rows(15), { word: 'window', level: 'A1' }], pool).block).toMatch(/сейчас 16 — убери 1/))
  it('есть негодное слово — нельзя, слово названо', () => expect(checkRows([...up(6), { word: 'silent', level: 'B2' }], pool).block).toMatch(/silent/))
  it('уровни не по возрастанию и нет B2 — предупреждения, но сохранить можно', () => {
    const c = checkRows(rows(6).map((r, i) => ({ ...r, level: i === 0 ? 'B1' : 'A1' })), pool)
    expect(c.block).toBeNull(); expect(c.warnings).toHaveLength(3); expect(c.warnings[0]).toMatch(/не по возрастанию/); expect(c.warnings[1]).toMatch(/Меньше трёх слов: B1\./); expect(c.warnings[2]).toMatch(/B2/)
  })
})

describe('рендер', () => {
  it('строка правки компактная: слово — перевод, уровень, «Изменить»; негодная — красная, с причиной и подсказкой, что нажать', () => {
    const view = viewRows([{ word: 'meet', level: 'A2' }, { word: 'silent', level: 'A1' }], pool)
    const html = renderToStaticMarkup(<LadderRows view={view} edit={() => {}} />)
    expect(html).toContain('пер-meet'); expect(html).toContain('class="ldLevel">A2<'); expect(html).toContain('aria-label="Изменить meet"')
    expect(html).not.toContain('ldRowBtns') // ▶ и ✎ — в той же строке, не отдельным рядом
    expect(html).not.toContain('class="ldLvl'); expect(html).not.toContain('Поднять meet выше') // уровни и стрелки спрятаны под «Изменить»
    expect(html).toContain('Не годится: перевод не озвучен голосом Пита'); expect(html).toContain('Нажми ✎.'); expect(html).toContain('ldRowBad')
  })
  it('раскрытая строка («Изменить»): фраза, пять ступеней («С нуля» и A1–B2), ↑ ↓ ✕; у первой «выше» выключено, у последней — «ниже»; раскрыта одна', () => {
    const view = viewRows([{ word: 'meet', level: 'A2' }, { word: 'silent', level: 'A1' }], pool)
    const html = renderToStaticMarkup(<LadderRows view={view} edit={() => {}} initialOpen="meet" />)
    expect(html).toContain('из фразы «Phrase 0 with meet»'); expect(html.match(/class="ldLvl/g)).toHaveLength(5); expect(html).toContain('>С нуля<')
    expect(html).toContain('aria-pressed="true">A2<'); expect(html).toMatch(/aria-label="Поднять meet выше" disabled=""/); expect(html).toContain('aria-label="Убрать meet"')
    expect(renderToStaticMarkup(<LadderRows view={view} edit={() => {}} initialOpen="silent" />)).toMatch(/aria-label="Опустить silent ниже" disabled=""/)
  })
  it('строки только для чтения — без кнопок, с уровнем', () => {
    const html = renderToStaticMarkup(<LadderRows view={[{ word: 'meet', translation: 'пер-meet', level: 'A1', moduleTitle: '', why: null }]} />)
    expect(html).not.toContain('<button'); expect(html).toContain('class="ldLevel">A1<')
  })
  it('выбор слова закрыт кнопкой; при пятнадцати словах — объяснение вместо добавления', () => {
    expect(renderToStaticMarkup(<LadderPicker pool={pool} rows={rows(3)} edit={() => {}} />)).toContain('+ Добавить слово')
    expect(renderToStaticMarkup(<LadderPicker pool={pool} rows={rows(15)} edit={() => {}} />)).toMatch(/уже 15 слов.*disabled|disabled.*уже 15 слов/)
  })
  it('сторожа: форма подключена во вкладку «Запуск», сохраняет ключ лесенки, которую читает игра', () => {
    const read = p => readFileSync(new URL(p, import.meta.url), 'utf8')
    expect(read('../launch/AdminLaunchTab.jsx')).toContain('<AdminLadderCard onNow={setIntro} />')
    expect(read('./useLadderForm.js')).toContain('saveAppSetting(LADDER_KEY, v)'); expect(read('./useLadderForm.js')).toContain('getAppSetting(LADDER_KEY)')
    expect(read('../../pitrace/intro/introReady.js')).toContain('getAppSetting(LADDER_KEY)')
  })
})
