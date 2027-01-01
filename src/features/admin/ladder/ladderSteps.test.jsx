import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { viewRows, checkRows } from './ladderForm.js'
import { presetRows, fillRows, fillGain, isShortLadder } from './ladderPreset.js'
import { voiceJobs } from './ladderOwn.js'
import { ladderSteps, wordsText, voiceErr } from './ladderSteps.js'
import { ladderHead } from './ladderHead.js'
import LadderHead from './LadderHead.jsx'
import LadderMore from './LadderMore.jsx'

// Раздел «Первая игра новичка»: какой шаг сейчас, ОДНА строка состояния и ОДНО главное действие в каждом состоянии.
const libOf = rows => new Map(rows.flatMap(r => [[r.word, { url: `u/${r.word}` }], [`ru:${r.translation}`, { url: `u/ru-${r.word}` }]]))
const NOW_BAD = { ok: false, why: 'few', words: [], hasSetting: false }
const form = (rows, lib, over = {}) => {
  const voice = { lib, busy: null, progress: { done: 0, total: 0 }, errors: {}, ...over.voice }
  return { view: viewRows(rows, [], lib), check: checkRows(rows, [], lib), rows, dirty: true, hasSaved: false, editing: true, now: NOW_BAD, ...over, voice }
}
const state = (rows, lib, over) => ladderSteps(form(rows, lib, over))
const headOf = (rows, lib, over) => { const f = form(rows, lib, over); return ladderHead(f, f.editing ? ladderSteps(f) : null) }
const html = (rows, lib, over, p = {}) => { const f = form(rows, lib, over), steps = f.editing ? ladderSteps(f) : null; return renderToStaticMarkup(<LadderHead head={ladderHead(f, steps)} steps={steps} busy={false} onAction={() => {}} {...p} />) }
const full12 = presetRows(), all = full12.filter(r => !['hello', 'cat', 'dog', 'window', 'mirror', 'wheat', 'ceiling'].includes(r.word)) // all — лесенка из 8 слов (как у владельца до расширения до 12)

describe('три шага', () => {
  it('мало слов — шаг 1; без озвучки — шаг 2; всё озвучено — шаг 3; сохранено — 0', () => {
    expect(state(all.slice(0, 4), libOf(all))).toMatchObject({ current: 1, words: { status: '4 из 6–15', hint: 'Добавь ещё 2 слова.' }, save: { can: false } })
    expect(state(all, new Map())).toMatchObject({ current: 2, sound: { status: 'озвучено 0 из 8', left: 8 }, save: { can: false, why: 'Сначала шаг 2: озвучь слова.' } })
    expect(state(all, libOf(all))).toMatchObject({ current: 3, sound: { ok: true }, save: { can: true, why: null } })
    expect(state(all, libOf(all), { dirty: false, hasSaved: true })).toMatchObject({ current: 0, save: { saved: true } })
  })
  it('часть озвучена — считаются только слова с обеими записями', () => {
    const lib = libOf(all.slice(0, 3)); lib.delete('ru:мост')
    expect(state(all, lib).sound).toMatchObject({ status: 'озвучено 2 из 8', left: 6 }); expect(voiceJobs(all, lib)).toHaveLength(11)
  })
  it('жёлтые советы сохранению не мешают', () => {
    const s = state(all.slice(0, 6).map(r => ({ ...r, level: 'A1' })), libOf(all))
    expect(s.words.notes.length).toBeGreaterThan(0); expect(s.save.can).toBe(true)
  })
  it('склонение и понятный текст ошибки', () => {
    expect([1, 2, 5, 11, 21].map(wordsText)).toEqual(['1 слово', '2 слова', '5 слов', '11 слов', '21 слово'])
    expect(voiceErr('[generateSpeech] сеть недоступна')).toBe('сеть недоступна')
  })
})

describe('строка состояния и главное действие', () => {
  it('не настроена, игра не собирается — красная, главная кнопка «Взять готовый набор»', () => {
    const h = headOf([], new Map(), { editing: false })
    expect(h).toMatchObject({ tone: 'bad', text: 'Не настроена — новичкам игру пока не предлагаем', action: 'preset', label: 'Взять готовый набор (15 слов)', primary: true })
    const out = html([], new Map(), { editing: false })
    expect(out).toMatch(/class="primaryBtn ldMain"[^>]*>Взять готовый набор \(15 слов\)/); expect(out.match(/<button/g)).toHaveLength(1); expect(out).not.toContain('ladder-steps')
  })
  it('не настроена, но игра идёт на автоподборе — зелёная, готовый набор второстепенной кнопкой', () => {
    const h = headOf([], new Map(), { editing: false, now: { ok: true, source: 'auto', words: Array(8).fill({}) } })
    expect(h).toMatchObject({ tone: 'ok', text: '✓ Готова: игра сама подобрала 8 слов из твоих фраз', action: 'preset', primary: false })
  })
  it('шаг 1 — «+ Добавить слова»; лишние слова — «Показать слова»', () => {
    expect(headOf(all.slice(0, 4), libOf(all))).toMatchObject({ tone: 'todo', text: 'Шаг 1 из 3 · слов 4, нужно 6–15', note: 'Добавь ещё 2 слова.', action: 'more', label: '+ Добавить слова' })
    expect(headOf([...full12, { word: 'sun', translation: 'солнце', level: 'A1', moduleId: null }], libOf(full12))).toMatchObject({ action: 'words', note: 'Убери 1 слово: ✎ у слова → «✕ убрать».' })
  })
  it('шаг 2 — «Озвучить всё (осталось N слов)», пояснение «?» про озвучку; идёт озвучка — прогресс вместо кнопки', () => {
    expect(headOf(all, new Map())).toMatchObject({ tone: 'todo', text: 'Шаг 2 из 3 · озвучено 0 из 8', action: 'voice', label: '🔊 Озвучить всё (осталось 8 слов)', help: 'voice', primary: true })
    const out = html(all, new Map())
    expect(out).toContain('data-current="2"'); expect(out).toContain('data-help="voice"'); expect(out.match(/<button/g)).toHaveLength(2) // «?» и главная
    const busy = html(all, new Map(), { voice: { busy: 'bridge', progress: { done: 2, total: 16 } } })
    expect(busy).toContain('Озвучиваю: bridge… 3 из 16'); expect(busy).toContain('width:13%'); expect(busy).not.toContain('ladder-do-voice')
  })
  it('озвучка упала (кончились кредиты, от займа отказались) — красная строка с причиной, кнопка остаётся', () => {
    const h = headOf(all, libOf(all.slice(0, 6)), { voice: { errors: { courage: 'закончились кредиты ElevenLabs', drought: 'закончились кредиты ElevenLabs' } } })
    expect(h).toMatchObject({ tone: 'bad', action: 'voice', label: '🔊 Озвучить всё (осталось 2 слова)', note: 'Не озвучилось: courage, drought. Закончились кредиты ElevenLabs. Пополни их или согласись занять у Мии — и нажми ещё раз.' })
  })
  it('шаг 3 — самое заметное: «осталось сохранить» и кнопка «Сохранить»; шаги 1–2 отмечены сделанными', () => {
    expect(headOf(all, libOf(all))).toMatchObject({ tone: 'save', text: 'Шаг 3 из 3 · осталось сохранить', note: 'Пока не сохранено, игра эти слова не использует.', action: 'save', label: 'Сохранить', help: 'save' })
    const out = html(all, libOf(all))
    expect(out).toContain('ldHead_save'); expect(out).toMatch(/data-testid="ladder-step-voice" data-state="done"/); expect(out).toMatch(/data-testid="ladder-step-save" data-state="now"/)
    expect(out).toContain('① Слова ✓'); expect(out).toContain('② Озвучка ✓'); expect(out).toContain('③ Сохранить<')
  })
  it('сохранена, годна и полная (15 слов) — «✓ Готова: 15 слов» и второстепенная «Изменить»; «Сохранено» не повторяется', () => {
    const over = { dirty: false, hasSaved: true, now: { ok: true, source: 'setting', words: full12 } }
    expect(headOf(full12, libOf(full12), over)).toMatchObject({ tone: 'ok', text: '✓ Готова: 15 слов', action: 'toggle', label: 'Изменить', primary: false, note: null })
    const out = html(full12, libOf(full12), over)
    expect(out).not.toContain('Сохранено'); expect(out).toMatch(/class="aeRefresh ldAlt"[^>]*>Изменить/)
  })
  it('сохранена и годна, но короткая (8 слов) — жёлтая строка и ГЛАВНАЯ кнопка «Дополнить до 15 слов»; красного нет', () => {
    const over = { dirty: false, hasSaved: true, now: { ok: true, source: 'setting', words: all } }
    const h = headOf(all, libOf(all), over)
    expect(h).toMatchObject({ tone: 'warn', action: 'fill', label: 'Дополнить до 15 слов', primary: true })
    expect(h.text).toBe('Готова: 8 слов. Для точной оценки уровня нужно 15 — по три на ступень, от «с нуля» до B2')
    const out = html(all, libOf(all), over)
    expect(out).toContain('ldHead_warn'); expect(out).not.toContain('ldHead_bad'); expect(out).toMatch(/class="primaryBtn ldMain"[^>]*data-testid="ladder-fill"|data-testid="ladder-fill"[^>]*class="primaryBtn ldMain"/)
  })
  it('«Дополнить до 15»: слова владельца на месте, добор — из готового набора до трёх на ступень, порядок по ступеням; полной лесенке добавлять нечего', () => {
    const filled = fillRows(all)
    expect(filled).toHaveLength(15); for (const r of all) expect(filled).toContainEqual(r)
    for (const l of ['A0', 'A1', 'A2', 'B1', 'B2']) expect(filled.filter(r => r.level === l), l).toHaveLength(3)
    const lv = filled.map(r => ['A0', 'A1', 'A2', 'B1', 'B2'].indexOf(r.level)); expect(lv).toEqual([...lv].sort((x, y) => x - y))
    expect(fillRows(full12)).toBe(full12); expect(fillGain(full12)).toBe(0); expect(fillGain(all)).toBe(7)
    expect(isShortLadder(all)).toBe(true); expect(isShortLadder(full12)).toBe(false)
    const own = [{ word: 'sun', translation: 'привет', level: 'A0', moduleId: null }] // перевод «привет» уже занят своим словом — готовое «hello» не добавится вторым
    expect(fillRows(own).filter(r => r.translation === 'привет')).toHaveLength(1)
  })
  it('сохранена, но сломалась (пропала озвучка) — красная строка «Игра не собирается» и кнопка, что нажать', () => {
    const h = headOf(all, libOf(all.slice(0, 7)), { dirty: false, hasSaved: true })
    expect(h).toMatchObject({ tone: 'bad', text: 'Игра не собирается · озвучено 7 из 8', action: 'voice', label: '🔊 Озвучить всё (осталось 1 слово)' })
  })
})

describe('«Ещё действия» и сторожа', () => {
  const f = (over = {}) => ({ ...form(all.slice(0, 6), libOf(all)), pool: [], cefr: null, busy: false, edit: () => {}, ...over })
  it('свёрнуто — одна кнопка; раскрыто — добавить слово, заменить набором/автоподбором, убрать свою, загрузить заново', () => {
    expect(renderToStaticMarkup(<LadderMore f={f()} open={false} onToggle={() => {}} />).match(/<button/g)).toHaveLength(1)
    const out = renderToStaticMarkup(<LadderMore f={f({ hasSaved: true })} open onToggle={() => {}} />)
    for (const t of ['+ Добавить слово из фраз', '+ Своё слово', 'Заменить готовым набором (15 слов)', 'Заменить автоподбором из фраз', 'Убрать свою лесенку', 'Загрузить заново']) expect(out).toContain(t)
    expect(out).toContain('Пока недоступно: в опубликованных фразах меньше шести годных слов.'); expect(out).not.toContain('Собрать с пустого списка')
  })
  it('своей лесенки нет — «Собрать с пустого списка» и автоподбор; при 15 словах добавление заменено пояснением', () => {
    const start = renderToStaticMarkup(<LadderMore f={f({ editing: false })} open onToggle={() => {}} />)
    expect(start).toContain('Собрать с пустого списка'); expect(start).toContain('Взять автоподбор из фраз'); expect(start).not.toContain('Заменить готовым набором')
    const full = renderToStaticMarkup(<LadderMore f={f({ rows: full12 })} open onToggle={() => {}} />)
    expect(full).toContain('В списке уже 15 слов.'); expect(full).not.toContain('+ Своё слово')
  })
  it('прогресс считает сам проход озвучки; заём кредитов и готовый набор на месте', () => {
    const read = p => readFileSync(new URL(p, import.meta.url), 'utf8')
    const hook = read('./useLadderVoice.js')
    expect(hook).toContain('setProgress({ done: i + 1, total: jobs.length })'); expect(hook).toContain('borrow(await pass(rows)')
    expect(read('./AdminLadderCard.jsx')).toContain('preset: f.takePreset')
  })
})
