import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { launchState } from './raceLaunchState.js'
import RaceLaunch from './RaceLaunch.jsx'

// Нет jsdom: правило строки — чистая функция, разметка — renderToStaticMarkup, связку мест — сторожами по исходникам (как SayAloudLaunch.test.jsx)
const read = rel => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')
const ok = (due, unvoiced = 0) => ({ ok: true, reason: null, need: 0, have: 8, due, unvoiced })
const few = { ok: false, reason: 'few', need: 4, have: 2, due: 2, unvoiced: 0 }
const html = (ready, props = {}) => renderToStaticMarkup(<RaceLaunch race={{ deps: {}, ready, reload: () => {} }} {...props} />)

describe('строка игры в шапке «Моей памяти»', () => {
  it('игра собирается — строка без своего числа (число «пора» одно — на кнопке «Повторить»)', () => {
    expect(launchState(ok(2))).toMatchObject({ kind: 'play' })
    expect(launchState(ok(0))).toMatchObject({ kind: 'play' })
    expect(launchState(ok(25))).not.toHaveProperty('count')
    const out = html(ok(7))
    expect(out).toContain('data-testid="race-launch"')
    expect(out).toContain('Встряхни память')
    expect(out).toContain('или сыграй:')
    expect(out.replace(/<[^>]+>/g, '')).not.toMatch(/\d/) // ни одного числа в строке игры
  })
  it('главной кнопки нет (всё повторено) — строка не начинается с «или»', () => {
    const out = html(ok(0), { main: false })
    expect(out).toContain('можно сыграть:')
    expect(out).not.toContain('или сыграй')
  })
  it('слов мало — «игра откроется через N слов»; админу строка игры остаётся (режим теста)', () => {
    expect(launchState(few)).toMatchObject({ kind: 'need', need: 4 })
    expect(launchState(few, true)).toMatchObject({ kind: 'play', short: true })
    const out = html(few)
    expect(out).toContain('Игра «Встряхни память» откроется через 4 слова')
    expect(out).not.toContain('data-testid="race-launch"')
    expect(html({ ...few, need: 1 })).toContain('через 1 слово')
    expect(html({ ...few, need: 5 })).toContain('через 5 слов')
    const admin = html(few, { isAdmin: true })
    expect(admin).toContain('data-testid="race-launch"')
    expect(admin).toContain('только «Режим теста»')
  })
  it('слова без озвучки: ученику — нейтрально и без числа, админу — число', () => {
    const student = html({ ...few, unvoiced: 3 })
    expect(student).toContain('Часть слов ещё готовится к игре')
    expect(student).not.toContain('озвучк')
    expect(html(ok(1, 3))).not.toContain('озвучк') // ученик с собранной игрой ничего не видит
    expect(html(ok(1, 3), { isAdmin: true })).toContain('без озвучки (в игру не идут): 3 слова')
  })
  it('пусто, не загрузилось, отпуск — ничего', () => {
    expect(launchState(null)).toEqual({ kind: 'none' })
    expect(launchState({ ok: false, reason: 'empty', need: 6, due: 0 })).toEqual({ kind: 'none' })
    expect(launchState({ ok: false, reason: 'offline', due: 0 }, true)).toEqual({ kind: 'none' })
    expect(launchState({ ok: false, reason: 'vacation', due: 0 }, true)).toEqual({ kind: 'none' })
    expect(html(null)).toBe('')
  })
  it('шапка: одна главная кнопка, строка игры в трёх состояниях, «Скажи вслух» нет; слой — отдельным куском; таймлайн — только админу', () => {
    const head = read('../LearnMainAction.jsx')
    expect(head.split('{game(').length - 1).toBe(3) // «Повторить», «Закрепить фразу», «Памяти пора отдыхать» (ошибка v3.3.418: кнопка стояла дважды)
    expect(head.split('{game(false)}').length - 1).toBe(1) // без главной кнопки — только «Памяти пора отдыхать»
    expect(head.split('<RaceLaunch ').length - 1).toBe(1)
    expect(head.split('<Cta ').length - 1).toBe(2) // «Повторить» и «Закрепить фразу» — в разных состояниях, одновременно одна
    expect(head).not.toContain('SayAloudLaunch')
    const vacation = head.slice(head.indexOf('if (view.vacation)'), head.indexOf('if (view.empty)'))
    expect(vacation).not.toContain('game(')
    const launch = read('./RaceLaunch.jsx')
    expect(launch).toContain('<span>Встряхни память</span>')
    expect(launch).not.toContain('Встряхнём')
    expect(launch).toContain("lazy(() => import('./RaceOverlay.jsx'))")
    expect(read('../LearnTab.jsx')).toContain('{isAdmin && <Suspense fallback={null}><TimelineOpenButton /></Suspense>}')
    const sheet = read('./RaceOverlay.jsx')
    expect(sheet).toContain('buildGamePlan(deps, { test: isAdmin && test, run })')
    expect(sheet).toContain('data-testid="race-stand-mode"') // админ может запустить ту же игру, что на стенде
    expect(sheet).toContain('forceDebug={isAdmin}')
    expect(sheet).toContain("'Встряхни память'")
  })
})
