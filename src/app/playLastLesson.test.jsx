import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { renderToStaticMarkup } from 'react-dom/server'
import { playLastLesson, playRequest } from './playLastLesson.js'
import { autoPlayDecision } from '../features/lessons/useModuleAutoPlay.js'
import { shouldAutoStart } from '../features/lessons/launchHelpers.js'
import ResumeEditingToast from '../shared/ui/ResumeEditingToast.jsx'
import { setLastEditedLesson } from '../shared/lib/lastEditedLesson.js'

const read = rel => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')

// Кнопка ▶ на плашке «Продолжить редактирование»: сразу играть последний правленый урок
describe('playLastLesson: ▶ на плашке админа', () => {
  const mk = () => ({ openModule: vi.fn(), openLesson: vi.fn() })

  it('модуль записан — схема модуля с просьбой играть урок, без похода в сеть', async () => {
    const to = mk(), deps = { unlock: vi.fn(), find: vi.fn() }
    const lesson = { id: 'l1', title: 'Старт', module: { id: 'm1', title: 'Фраза', isPro: true } }
    expect(await playLastLesson(lesson, to, deps)).toBe('module')
    expect(to.openModule).toHaveBeenCalledWith({ id: 'm1', title: 'Фраза', isPro: true, playLessonId: 'l1' })
    expect(deps.find).not.toHaveBeenCalled()
    expect(to.openLesson).not.toHaveBeenCalled()
  })

  it('звук открывается синхронно в самом тапе (включая звук сцен), до любых ожиданий', () => {
    const to = mk(), deps = { unlock: vi.fn(), find: vi.fn(() => new Promise(() => {})) }
    playLastLesson({ id: 'l1' }, to, deps)
    expect(deps.unlock).toHaveBeenCalledWith([{ type: 'scene' }])
  })

  it('модуля в записи нет — ищем по lesson_ids', async () => {
    const to = mk(), deps = { unlock: vi.fn(), find: vi.fn(async () => ({ id: 'm2', title: 'Другая', isPro: false })) }
    expect(await playLastLesson({ id: 'l2', title: 'Урок' }, to, deps)).toBe('module')
    expect(deps.find).toHaveBeenCalledWith('l2')
    expect(to.openModule).toHaveBeenCalledWith({ id: 'm2', title: 'Другая', isPro: false, playLessonId: 'l2' })
  })

  it('урок вне модулей или поиск упал — играем урок отдельно', async () => {
    for (const find of [async () => null, async () => { throw new Error('сеть') }]) {
      const to = mk()
      expect(await playLastLesson({ id: 'l3', title: 'Один' }, to, { unlock: vi.fn(), find })).toBe('lesson')
      expect(to.openLesson).toHaveBeenCalledWith({ id: 'l3', title: 'Один' })
      expect(to.openModule).not.toHaveBeenCalled()
    }
  })

  it('пустая запись — ничего не делаем', async () => {
    const to = mk(), deps = { unlock: vi.fn(), find: vi.fn() }
    expect(await playLastLesson(null, to, deps)).toBe(null)
    expect(deps.unlock).not.toHaveBeenCalled()
    expect(to.openModule).not.toHaveBeenCalled()
  })

  it('playRequest: модуль без названия не роняет просьбу', () => {
    expect(playRequest({ id: 'l1' }, { id: 'm1' })).toEqual({ id: 'm1', title: '', isPro: false, playLessonId: 'l1' })
  })
})

describe('схема модуля: просьба сразу играть урок', () => {
  const lessons = [{ id: 'a' }, { id: 'b' }]
  const base = { request: { lessonId: 'b' }, handled: null, lessons, loading: false, busy: false }

  it('уроки загружены и урок в модуле — открыть карточку запуска', () => {
    expect(autoPlayDecision(base)).toBe('play')
  })

  it('ждём, пока уроки грузятся или на экране ещё уроки прежнего модуля', () => {
    expect(autoPlayDecision({ ...base, loading: true })).toBe('wait')
    expect(autoPlayDecision({ ...base, lessons: [{ id: 'x' }] })).toBe('wait')
  })

  it('одна просьба — один запуск; без просьбы и во время урока — ничего', () => {
    expect(autoPlayDecision({ ...base, handled: base.request })).toBe('skip')
    expect(autoPlayDecision({ ...base, request: null })).toBe('skip')
    expect(autoPlayDecision({ ...base, busy: true })).toBe('skip')
    // новая просьба на тот же урок — новый объект, снова запуск
    expect(autoPlayDecision({ ...base, handled: { lessonId: 'b' } })).toBe('play')
  })
})

describe('карточка запуска: автозапуск без тапа «Начать урок»', () => {
  const base = { autoStart: true, visible: true, examIntro: false, hasResume: false }

  it('только по просьбе и только когда карточка показана', () => {
    expect(shouldAutoStart(base)).toBe(true)
    expect(shouldAutoStart({ ...base, autoStart: false })).toBe(false)
    expect(shouldAutoStart({ ...base, visible: false })).toBe(false)
  })

  it('чекпойнт «Продолжить / Сначала» и интро экзамена остаются решением человека', () => {
    expect(shouldAutoStart({ ...base, hasResume: true })).toBe(false)
    expect(shouldAutoStart({ ...base, examIntro: true })).toBe(false)
  })

  it('обычные запуски (без autoStart) идут как раньше', () => {
    const pre = read('../features/lessons/LaunchPreloader.jsx')
    expect(pre).toContain('autoStart = false')
    expect(pre).toContain('if (!(picked || autoGo) || choosing || !canStart || dissolving || autoStartedRef.current) return')
    expect(read('../features/lessons/LessonLaunchCard.jsx')).toContain('autoStart = false')
  })
})

describe('плашка «Продолжить редактирование»: кнопка ▶', () => {
  beforeEach(() => {
    const store = new Map()
    globalThis.localStorage = {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: k => store.delete(k),
    }
    setLastEditedLesson({ id: 'l1', title: 'Старт' })
  })

  it('с onPlay — мини-кнопка «Играть урок» между «Перейти» и крестиком', () => {
    const out = renderToStaticMarkup(<ResumeEditingToast onOpen={() => {}} onPlay={() => {}} onClose={() => {}} />)
    expect(out).toContain('data-testid="resume-toast-play"')
    expect(out).toContain('aria-label="Играть урок"')
    expect(out.indexOf('resumeToastGo')).toBeLessThan(out.indexOf('resumeToastPlay'))
    expect(out.indexOf('resumeToastPlay')).toBeLessThan(out.indexOf('resumeToastClose'))
  })

  it('без onPlay плашка прежняя — кнопки ▶ нет', () => {
    const out = renderToStaticMarkup(<ResumeEditingToast onOpen={() => {}} onClose={() => {}} />)
    expect(out).not.toContain('resumeToastPlay')
    expect(out).toContain('Перейти')
  })

  it('▶ закрывает плашку и зовёт onPlay; касание по pointerup, повторы гасятся', () => {
    const toast = read('../shared/ui/ResumeEditingToast.jsx')
    expect(toast).toMatch(/const play = \(\) => \{\s*if \(closingRef\.current\) return\s*dismiss\(\)\s*onPlay\(lesson\)/)
    expect(toast).toMatch(/className="resumeToastPlay"[\s\S]{0,200}onPointerUp=\{e => \{ if \(e\.pointerType === 'touch'\) play\(\) \}\} onClick=\{play\}/)
  })

  it('стили: кнопка не сжимается, 36×36, hover только для мыши', () => {
    const css = read('../styles/resume-toast.css')
    expect(css).toMatch(/\.resumeToastPlay \{[^}]*flex-shrink: 0;[^}]*width: 36px;[^}]*height: 36px;[^}]*padding: 0;/)
    expect(css).toMatch(/@media \(hover: hover\) \{[\s\S]*\.resumeToastPlay:hover/)
  })

  it('проводка: ShellV2 → админка → схема модуля → карточка запуска', () => {
    const shell = read('./ShellV2.jsx')
    expect(shell).toContain('onPlay={lesson => playLastLesson(lesson, { openModule: setModuleRequest')
    const tab = read('../features/admin/AdminModulesTab.jsx')
    expect(tab).toContain('play: moduleToOpen.playLessonId ? { lessonId: moduleToOpen.playLessonId } : null')
    expect(tab).toContain('autoPlay={openModule.play ?? null}')
    const view = read('../features/lessons/CurriculumView.jsx')
    expect(view).toContain('useModuleAutoPlay({ request: autoPlay, lessons, loading, busy: !!playerData, launchId, setLaunchId })')
    expect(view).toContain('autoStart={autoStartId === launchId}')
  })
})
