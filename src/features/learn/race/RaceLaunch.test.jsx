import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { launchState } from './raceLaunchState.js'

// Нет jsdom: правило кнопки — чистая функция, связку мест — сторожами по исходникам (как SayAloudLaunch.test.jsx)
const read = rel => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')
const ok = due => ({ ok: true, reason: null, need: 0, have: 8, due })
const few = { ok: false, reason: 'few', need: 4, have: 2, due: 2 }

describe('вход в игру из «Моей памяти»', () => {
  it('есть слова «пора» — «Сыграть» со счётчиком, не больше десяти', () => {
    expect(launchState(ok(2))).toEqual({ kind: 'play', count: 2 })
    expect(launchState(ok(25))).toEqual({ kind: 'play', count: 10 })
  })
  it('всё повторено — «Ещё игра»', () => {
    expect(launchState(ok(0))).toEqual({ kind: 'more' })
  })
  it('слов мало — подсказка; админу кнопка остаётся (режим теста)', () => {
    expect(launchState(few)).toEqual({ kind: 'need', need: 4 })
    expect(launchState(few, true)).toEqual({ kind: 'play', count: 2 })
  })
  it('пусто, не загрузилось, отпуск — ничего', () => {
    expect(launchState(null)).toEqual({ kind: 'none' })
    expect(launchState({ ok: false, reason: 'empty', need: 6, due: 0 })).toEqual({ kind: 'none' })
    expect(launchState({ ok: false, reason: 'offline', due: 0 }, true)).toEqual({ kind: 'none' })
    expect(launchState({ ok: false, reason: 'vacation', due: 0 }, true)).toEqual({ kind: 'none' })
  })
  it('кнопка стоит в шапке «Моей памяти», слой грузится отдельным куском, таймлайн — только админу', () => {
    const head = read('../LearnMainAction.jsx')
    expect(head.split('{games}').length - 1).toBe(3) // по одному набору кнопок на каждое состояние шапки (ошибка v3.3.418: кнопка стояла дважды)
    expect(head.split('<RaceLaunch ').length - 1).toBe(1)
    expect(head).toContain('{race.ready && !race.ready.ok && <SayAloudLaunch view={view} />}') // «Скажи вслух» — только пока «Встряхнём память» не собирается
    expect(read('./RaceLaunch.jsx')).toContain('<span>Встряхнём память</span>')
    expect(read('./RaceLaunch.jsx')).toContain("lazy(() => import('./RaceOverlay.jsx'))")
    expect(read('../LearnTab.jsx')).toContain('{isAdmin && <Suspense fallback={null}><TimelineOpenButton /></Suspense>}')
    const sheet = read('./RaceOverlay.jsx')
    expect(sheet).toContain('buildGamePlan(deps, { test: isAdmin && test, run })')
    expect(sheet).toContain('data-testid="race-stand-mode"') // админ может запустить ту же игру, что на стенде
    expect(sheet).toContain('forceDebug={isAdmin}')
  })
})
