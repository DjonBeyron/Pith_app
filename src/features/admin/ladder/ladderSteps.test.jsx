import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { viewRows, checkRows } from './ladderForm.js'
import { presetRows } from './ladderPreset.js'
import { voiceJobs } from './ladderOwn.js'
import { ladderSteps, wordsText, voiceErr } from './ladderSteps.js'
import LadderSteps from './LadderSteps.jsx'
import LadderStart from './LadderStart.jsx'

// «Три шага» формы лесенки: какой шаг сейчас, статусы, прогресс озвучки, почему нельзя сохранить.
const libOf = rows => new Map(rows.flatMap(r => [[r.word, { url: `u/${r.word}` }], [`ru:${r.translation}`, { url: `u/ru-${r.word}` }]]))
const state = (rows, lib, over = {}) => {
  const voice = { lib, busy: null, progress: { done: 0, total: 0 }, errors: {}, ...over.voice }
  return ladderSteps({ view: viewRows(rows, [], lib), check: checkRows(rows, [], lib), voice, dirty: over.dirty ?? true, hasSaved: over.hasSaved ?? false })
}
const html = (steps, p = {}) => renderToStaticMarkup(<LadderSteps steps={steps} dirty saving={false} voiceBusy={false} onVoice={() => {}} onSave={() => {}} {...p} />)
const all = presetRows()

describe('порядок шагов', () => {
  it('мало слов — шаг 1: сколько добавить; сохранить нельзя, причина одной строкой', () => {
    const s = state(all.slice(0, 4), libOf(all))
    expect(s.current).toBe(1); expect(s.words.status).toBe('4 из 6–8'); expect(s.words.hint).toBe('Добавь ещё 2 слова — кнопки под списком.')
    expect(s.save.can).toBe(false); expect(s.save.why).toBe('Сначала шаг 1: в лесенке должно быть 6–8 слов.')
  })
  it('готовый набор без озвучки — шаг 2: «озвучено 0 из 8», осталось 8 слов; сохранить нельзя — «сначала шаг 2»', () => {
    const s = state(all, new Map())
    expect(s.current).toBe(2); expect(s.words.ok).toBe(true); expect(s.sound.status).toBe('озвучено 0 из 8'); expect(s.sound.left).toBe(8)
    expect(s.save.can).toBe(false); expect(s.save.why).toBe('Сначала шаг 2: озвучь слова.')
    const out = html(s)
    expect(out).toContain('data-current="2"'); expect(out).toContain('🔊 Озвучить всё (осталось 8 слов)'); expect(out).toContain('primaryBtn')
    expect(out).toContain('Каждому слову нужны две записи голосом Пита'); expect(out).toMatch(/data-testid="ladder-save"[^>]*disabled|disabled=""[^>]*data-testid="ladder-save"/)
  })
  it('часть озвучена — считаются только слова с обеими записями', () => {
    const lib = libOf(all.slice(0, 3)); lib.delete('ru:мост')
    const s = state(all, lib)
    expect(s.sound.status).toBe('озвучено 2 из 8'); expect(s.sound.left).toBe(6); expect(voiceJobs(all, lib)).toHaveLength(11)
  })
  it('идёт озвучка — прогресс «Озвучиваю: water… 3 из 16» и полоска, кнопки нет', () => {
    const s = state(all, new Map(), { voice: { busy: 'bridge', progress: { done: 2, total: 16 } } })
    expect(s.current).toBe(2); expect(s.sound.progress.text).toBe('Озвучиваю: bridge… 3 из 16')
    const out = html(s, { voiceBusy: true })
    expect(out).toContain('data-testid="ladder-progress"'); expect(out).toContain('width:13%'); expect(out).not.toContain('ladder-voice-all')
  })
  it('всё озвучено — шаг 3: «✓ Все слова озвучены», кнопки озвучки нет, «Сохранить» включена', () => {
    const s = state(all, libOf(all))
    expect(s.current).toBe(3); expect(s.sound.ok).toBe(true); expect(s.save.can).toBe(true); expect(s.save.why).toBe(null)
    const out = html(s)
    expect(out).toContain('✓ Все слова озвучены'); expect(out).not.toContain('ladder-voice-all'); expect(out).not.toContain('Каждому слову нужны')
    expect(out).toMatch(/data-testid="ladder-step-voice" data-state="done"/); expect(out).toMatch(/data-testid="ladder-step-save" data-state="now"/)
  })
  it('сохранено — все шаги сделаны, кнопки «Сохранить» нет', () => {
    const s = state(all, libOf(all), { dirty: false, hasSaved: true })
    expect(s.current).toBe(0); expect(s.save.saved).toBe(true)
    const out = html(s, { dirty: false })
    expect(out).not.toContain('data-testid="ladder-save"'); expect(out).toContain('>✓ Сохранено<')
  })
  it('озвучка упала (кончились кредиты, от займа отказались) — одна строка в шаге 2, кнопка остаётся', () => {
    const s = state(all, libOf(all.slice(0, 6)), { voice: { errors: { courage: 'закончились кредиты ElevenLabs', drought: 'закончились кредиты ElevenLabs' } } })
    expect(s.current).toBe(2); expect(s.sound.error).toBe('Не озвучилось: courage, drought. Закончились кредиты ElevenLabs. Пополни их или согласись занять у Мии — и нажми ещё раз.')
    expect(voiceErr('[generateSpeech] сеть недоступна')).toBe('сеть недоступна')
    const out = html(s)
    expect(out).toContain('data-testid="ladder-voice-error"'); expect(out).toContain('осталось 2 слова')
  })
  it('жёлтые подсказки — мелко в шаге 1, сохранению не мешают', () => {
    const rows = all.slice(0, 6).map(r => ({ ...r, level: 'A1' }))
    const s = state(rows, libOf(all))
    expect(s.words.notes.length).toBeGreaterThan(0); expect(s.save.can).toBe(true)
    expect(html(s)).toContain('class="ldStepNote" data-testid="ladder-warning"')
  })
  it('склонение', () => expect([1, 2, 5, 11, 21].map(wordsText)).toEqual(['1 слово', '2 слова', '5 слов', '11 слов', '21 слово']))
})

describe('начало и сторожа', () => {
  it('главная кнопка — готовый набор; автоподбор и пустой список — второстепенные, у каждой строка «что это»', () => {
    const out = renderToStaticMarkup(<LadderStart canAuto onPreset={() => {}} onAuto={() => {}} onEmpty={() => {}} />)
    expect(out).toMatch(/class="primaryBtn ldMain"[^>]*>Взять готовый набор \(8 слов\)/); expect(out).toContain('останется озвучить и сохранить')
    expect(out).toMatch(/class="aeRefresh ldAlt"[^>]*>Взять автоподбор за основу/); expect(out).toMatch(/class="aeRefresh ldAlt"[^>]*>Собрать с пустого списка/)
    expect(out.indexOf('готовый набор')).toBeLessThan(out.indexOf('автоподбор'))
    expect(renderToStaticMarkup(<LadderStart canAuto={false} onPreset={() => {}} onAuto={() => {}} onEmpty={() => {}} />)).toContain('Пока недоступно')
  })
  it('прогресс считает сам проход озвучки; заём кредитов и готовый набор на месте', () => {
    const read = p => readFileSync(new URL(p, import.meta.url), 'utf8')
    const hook = read('./useLadderVoice.js')
    expect(hook).toContain('setProgress({ done: i + 1, total: jobs.length })'); expect(hook).toContain('borrow(await pass(rows)')
    expect(read('./AdminLadderCard.jsx')).toContain('onPreset={f.takePreset}')
  })
})
