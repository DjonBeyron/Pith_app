import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { buildLaunchStats } from './launchStats.js'
import { formatLaunchReport } from './launchReportMd.js'
import { launchVerdict } from './launchVerdict.js'
import { introRow } from './launchIntro.js'
import { rowShort } from './launchRowText.js'
import { countRow, percentRow, boolRow } from './launchRows.js'
import { THRESHOLDS } from './launchThresholds.js'
import { HELP } from './help/helpTexts.js'
import LaunchContent from './LaunchContent.jsx'
import LaunchRow from './LaunchRow.jsx'

// Вкладка «Запуск»: условие «Первая игра новичка» в общем счёте, общий итог, компактные строки наполнения, тексты «?».
const empty = { curricula: [], lessonCards: [], wordAudio: new Map(), pushTemplates: [], scenes: [] }

describe('первая игра — одно из условий общего счёта', () => {
  it('без параметра intro (отчёт scripts/launch-stats.mjs) строки нет и счёт прежний', () => {
    const s = buildLaunchStats(empty)
    expect(s.rows.some(r => r.id === 'intro')).toBe(false)
    expect(formatLaunchReport(s)).not.toContain('Первая игра новичка')
    expect(readFileSync(new URL('../../../../scripts/launch-stats.mjs', import.meta.url), 'utf8')).not.toContain('intro:')
  })
  it('игра собралась — счёт вырос ровно на одно; строка стоит первой', () => {
    const base = buildLaunchStats(empty).summary
    const off = buildLaunchStats({ ...empty, intro: { ok: false } }), on = buildLaunchStats({ ...empty, intro: { ok: true } })
    expect(off.summary.total).toBe(base.total + 1); expect(off.summary.passed).toBe(base.passed)
    expect(on.summary.passed).toBe(off.summary.passed + 1); expect(on.rows[0].id).toBe('intro')
    expect(off.rows[0]).toMatchObject({ status: 'fail', hint: 'Настрой в разделе «Первая игра новичка» выше: слова → озвучка → сохранить.' })
  })
  it('своя лесенка годна, но короче 15 слов — условие ВЫПОЛНЕНО (в счёт входит), а строка жёлтая: «стоит поправить»', () => {
    const words = n => Array.from({ length: n }, (_, i) => ({ word: `w${i}`, level: ['A0', 'A1', 'A2', 'B1', 'B2'][Math.floor(i / 3)] ?? 'B2' }))
    const short = introRow({ ok: true, source: 'setting', words: words(8) })
    expect(short).toMatchObject({ status: 'ok', soft: true }); expect(short.note).toContain('Слов в игре 8'); expect(short.note).toContain('Дополнить до 15 слов')
    expect(rowShort(short)).toBe('готова · стоит поправить')
    expect(introRow({ ok: true, source: 'setting', words: words(15) }).soft).toBeUndefined()
    expect(introRow({ ok: true, source: 'auto', words: words(8) }).soft).toBeUndefined() // автоподбор — не своя лесенка, дополнять нечего
    const stats = buildLaunchStats({ ...empty, intro: { ok: true, source: 'setting', words: words(8) } }), full = buildLaunchStats({ ...empty, intro: { ok: true } })
    expect(stats.summary.passed).toBe(full.summary.passed)
    expect(launchVerdict(stats).parts[0]).toMatchObject({ text: 'Первая игра: готова, стоит дополнить до 15 слов', tone: 'warn' })
  })
  it('слова игры ещё грузятся — «нет данных», в счёт не идёт', () => {
    expect(introRow(null)).toMatchObject({ status: 'nodata', note: 'слова игры ещё загружаются' })
    expect(buildLaunchStats({ ...empty, intro: null }).summary.unknown).toBe(1)
  })
})

describe('общий итог', () => {
  it('называет оба раздела; готово — только когда выполнено всё', () => {
    const v = launchVerdict(buildLaunchStats({ ...empty, intro: { ok: true } }))
    expect(v.tone).toBe('bad'); expect(v.text).toBe('К запуску пока не готово')
    expect(v.parts[0]).toEqual({ id: 'game', text: 'Первая игра: готова', tone: 'ok' }); expect(v.parts[1].text).toMatch(/^Наполнение: \d+ из \d+$/)
    expect(launchVerdict(buildLaunchStats({ ...empty, intro: { ok: false } })).parts[0]).toMatchObject({ text: 'Первая игра: не готова', tone: 'bad' })
    const done = { rows: [introRow({ ok: true })], summary: { passed: 1, total: 1, unknown: 0, ready: true } }
    expect(launchVerdict(done)).toMatchObject({ tone: 'ok', text: '✓ Приложение готово к запуску' })
  })
})

describe('строки наполнения', () => {
  it('короткая подпись: есть X из Y, проценты, лишние, пуши, первая игра', () => {
    expect(rowShort(countRow(THRESHOLDS.feed, 'feed', 4))).toBe('есть 4 из 40')
    expect(rowShort(countRow(THRESHOLDS.unset, 'unset', 3, { limit: 'max' }))).toBe('есть 3, нужно 0')
    expect(rowShort(percentRow(THRESHOLDS.media, 'media', 2, 4))).toBe('50% из 100%')
    expect(rowShort(boolRow(THRESHOLDS.push, 'push', false, { items: [{ id: 'a', title: 'A' }] }))).toBe('выключено: 1')
    expect(rowShort(introRow({ ok: false }))).toBe('не готова'); expect(rowShort(introRow(null))).toBe('нет данных')
  })
  it('в строке нет текста «зачем» — он под «?»; раскрытие — только по нажатию', () => {
    const out = renderToStaticMarkup(<LaunchRow row={countRow(THRESHOLDS.feed, 'feed', 4, { items: [{ id: 'm1', title: 'Фраза' }], itemsLabel: 'Фразы' })} />)
    expect(out).not.toContain(THRESHOLDS.feed.why); expect(out).toContain('data-help="row-feed"'); expect(out).not.toContain('lnItems'); expect(out).toContain('есть 4 из 40')
  })
  it('по умолчанию видны только невыполненные; выполненные и справочные — под кнопками; порядок — как считать', () => {
    const stats = buildLaunchStats({ ...empty, intro: { ok: true } })
    const out = renderToStaticMarkup(<LaunchContent stats={stats} loading={false} onReload={() => {}} />)
    const shown = [...out.matchAll(/data-testid="launch-row" data-id="([a-z_]+)" data-status="([a-z]+)"/g)].map(m => m[2])
    expect(shown.length).toBeGreaterThan(0); expect(shown.every(s => s === 'fail' || s === 'nodata')).toBe(true)
    expect(out).toContain(`${stats.summary.passed} из ${stats.summary.total} выполнено`); expect(out).toMatch(/Выполнено \(\d+\) ▾/); expect(out).toContain('Справочно (2) ▾')
    expect(stats.rows.map(r => r.id).slice(0, 6)).toEqual(['intro', 'feed', 'diff_easy', 'diff_mid', 'diff_hard', 'diff_unset'])
  })
})

describe('пояснения «?»', () => {
  it('есть все общие окна; тексты короткие (2–4 абзаца) и без служебных слов', () => {
    expect(Object.keys(HELP).sort()).toEqual(['colors', 'content', 'game', 'levels', 'save', 'total', 'voice'])
    for (const h of Object.values(HELP)) { expect(h.text.length).toBeGreaterThanOrEqual(2); expect(h.text.length).toBeLessThanOrEqual(4); expect(h.text.join(' ')).not.toMatch(/word_audio|app_settings|RLS|introReady/) }
    expect(HELP.colors.text.join(' ')).toMatch(/Красный.*Жёлтый.*Зелёный.*Серый/)
  })
  it('окно одно на вкладку, анимации — стандарт приложения', () => {
    const read = p => readFileSync(new URL(p, import.meta.url), 'utf8')
    expect(read('./help/HelpButton.jsx')).toContain('useHudPopupExit(open)')
    const css = read('../../../styles/admin-help.css')
    expect(css).toContain('popSpringIn'); expect(css).toContain('hudPopOut'); expect(css).toContain('prefers-reduced-motion')
  })
})
