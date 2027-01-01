import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { guideSteps, GUIDE_TARGETS } from './guideSteps.js'
import { guidePlace, guideScroll, pickTarget, targetRoom, pitScale, PIT_W, PIT_H, PIT_SMALL, BUBBLE_NEED } from './guidePlace.js'
import { createGuideVoice, PART_GAP_MS } from './guideVoice.js'
import GuideBubble from './GuideBubble.jsx'
import GuidePit from './GuidePit.jsx'
import MemoryGuide from './MemoryGuide.jsx'
import { storyOf } from '../../intro/introFlow.js'
import { INTRO_TEXTS } from '../../../shared/lib/intro/introTexts.js'

const read = p => readFileSync(new URL(p, import.meta.url), 'utf8')
const story = (o, voice) => { const s = storyOf(o); return { ...s, voice: voice ?? s.lines.map((_, i) => [`u${i}`]) } }

describe('guideSteps — шаги проводника', () => {
  it('четыре фразы рассказа по своим местам; фраза про слова — перед последней (про ленту)', () => {
    const steps = guideSteps(story({ seeded: ['keep', 'you'], total: 2 }))
    expect(steps.map(s => s.id)).toEqual(['count', 'stairs', 'fresh', 'words', 'feed'])
    expect(steps.map(s => s.target)).toEqual(['count', 'stairs', 'fresh', 'main', 'feed'])
    expect([steps[0], steps[1], steps[2], steps[4]].map(s => s.text)).toEqual(INTRO_TEXTS.story)
    expect(steps[3].text).toContain('keep, you')
    expect(steps.map(s => s.voice)).toEqual([['u0'], ['u1'], ['u2'], ['u4'], ['u3']]) // голос едет вместе со своей строкой
  })
  it('ошибок не было или слова были для знакомства — фраза без места (по центру); запись не удалась — фразы нет', () => {
    expect(guideSteps(story({ total: 0 }))[3]).toMatchObject({ id: 'words', target: null, text: INTRO_TEXTS.mistakesNone })
    expect(guideSteps(story({ total: 2, ownOnly: true }))[3]).toMatchObject({ target: null, text: INTRO_TEXTS.mistakesOwn })
    expect(guideSteps(story({ seeded: ['a', 'b', 'c', 'd'], total: 6 }))[3]).toMatchObject({ target: 'main', text: INTRO_TEXTS.mistakesMany })
    expect(guideSteps(story({ total: 3 })).map(s => s.id)).toEqual(['count', 'stairs', 'fresh', 'feed'])
    expect(guideSteps(null)).toEqual([])
  })
  it('у каждого места шага есть селекторы; последний шаг — вкладка ленты', () => {
    for (const s of guideSteps(story({ seeded: ['a'], total: 1 }))) expect(GUIDE_TARGETS[s.target].length).toBeGreaterThan(0)
    expect(GUIDE_TARGETS.feed).toEqual(['[data-nav="feed"]'])
    expect(read('../../../app/ShellNav.jsx')).toContain('data-nav="feed"')
  })
})

describe('guidePlace — где встают Пит, облачко и подсветка', () => {
  const S = { vw: 375, vh: 812, top: 90, bottom: 80 }
  it('цель наверху — Пит под ней, облачко под Питом (привязано верхом); цель не перекрыта', () => {
    const p = guidePlace({ ...S, rect: { left: 130, top: 240, width: 110, height: 110 } })
    expect(p.side).toBe('below')
    expect(p.pit.y).toBeGreaterThanOrEqual(240 + 110)
    expect(p.bubble.top).toBeGreaterThan(p.pit.y); expect(p.bubble.bottom).toBeUndefined()
    expect(p.ring).toEqual({ x: 124, y: 234, w: 122, h: 122 })
    expect(p.pit.x + PIT_W / 2).toBeCloseTo(185) // Пит по центру цели
  })
  it('цель на нижней панели — Пит над ней, облачко над Питом (привязано низом)', () => {
    const p = guidePlace({ ...S, rect: { left: 0, top: 750, width: 94, height: 62 } })
    expect(p.side).toBe('above')
    expect(p.pit.y + PIT_H).toBeLessThanOrEqual(750)
    expect(p.bubble.bottom).toBeGreaterThan(812 - p.pit.y - 10); expect(p.bubble.top).toBeUndefined()
    expect(p.pit.x).toBeGreaterThanOrEqual(8) // у левого края не вылезает
  })
  it('цели нет — Пит по центру, подсветки нет', () => {
    const p = guidePlace({ ...S, rect: null })
    expect(p.side).toBe('center'); expect(p.ring).toBeNull()
    expect(p.pit.x + PIT_W / 2).toBeCloseTo(187.5)
  })
  it('узкий и низкий экран: Пит меньше, облачко с полями 12 px, хвостик внутри облачка', () => {
    expect(pitScale(320, 568)).toBe(PIT_SMALL); expect(pitScale(375, 812)).toBe(1)
    const p = guidePlace({ vw: 320, vh: 568, top: 90, bottom: 70, rect: { left: 250, top: 100, width: 60, height: 60 } })
    expect(p.bubble.left).toBe(12); expect(p.bubble.right).toBe(12)
    expect(p.pit.x + PIT_W * PIT_SMALL).toBeLessThanOrEqual(312)
    expect(p.tailX).toBeGreaterThanOrEqual(26); expect(p.tailX).toBeLessThanOrEqual(296 - 26)
  })
  it('под целью тесно — облачко всё равно не уходит под нижнюю панель', () => {
    const p = guidePlace({ vw: 320, vh: 568, top: 90, bottom: 70, rect: { left: 20, top: 100, width: 280, height: 300 } })
    expect(p.bubble.top + BUBBLE_NEED).toBeLessThanOrEqual(568 - 70)
  })
  it('pickTarget: первое место, что помещается; не помещается ни одно — самое маленькое; нет элементов — null', () => {
    const big = { height: 400 }, small = { height: 90 }
    expect(pickTarget([big, small], 500)).toBe(big)
    expect(pickTarget([big, small], 100)).toBe(small)
    expect(pickTarget([big, small], 50)).toBe(small)
    expect(pickTarget([null, small], 500)).toBe(small)
    expect(pickTarget([null, null], 500)).toBeNull()
    expect(targetRoom({ vh: 812, head: 90, bottom: 80 })).toBeGreaterThan(targetRoom({ vh: 568, head: 90, bottom: 70, k: PIT_SMALL }))
  })
  it('guideScroll: цель видна и места хватает — 0; иначе цель встаёт под шапку (в пределах прокрутки)', () => {
    expect(guideScroll({ rect: { top: 120, height: 100 }, vh: 812, head: 90, bottom: 80, cur: 0, max: 500 })).toBe(0)
    expect(guideScroll({ rect: { top: 600, height: 300 }, vh: 812, head: 90, bottom: 80, cur: 0, max: 800 })).toBe(500)
    expect(guideScroll({ rect: { top: 600, height: 300 }, vh: 812, head: 90, bottom: 80, cur: 0, max: 120 })).toBe(120)
    expect(guideScroll({ rect: { top: -200, height: 100 }, vh: 812, head: 90, bottom: 80, cur: 150, max: 800 })).toBe(-150)
    expect(guideScroll({ rect: null, vh: 812 })).toBe(0)
  })
})

describe('createGuideVoice — голос шага и рот', () => {
  const fake = () => { const a = { src: '', plays: [], paused: true, play() { a.plays.push(a.src); a.paused = false; return Promise.resolve() }, pause() { a.paused = true } }; return a }
  it('файлы реплики идут подряд; рот открыт, только пока звук действительно идёт; сама дальше не листает', () => {
    vi.useFakeTimers()
    const a = fake(), talk = []
    const v = createGuideVoice({ el: () => a, onTalk: on => talk.push(on) })
    v.say(['u1', 'u2'])
    expect(a.plays).toEqual(['u1']); expect(talk).toEqual([]) // до события playing рот закрыт
    a.onplaying(); expect(talk).toEqual([true])
    a.onended(); expect(talk).toEqual([true, false])
    vi.advanceTimersByTime(PART_GAP_MS); expect(a.plays).toEqual(['u1', 'u2'])
    a.onplaying(); a.onended(); vi.advanceTimersByTime(60_000)
    expect(a.plays).toEqual(['u1', 'u2']); expect(talk.at(-1)).toBe(false)
    vi.useRealTimers()
  })
  it('новый шаг останавливает звук прежней реплики; опоздавшие события прежней рот не трогают', () => {
    const a = fake(), talk = []
    const v = createGuideVoice({ el: () => a, onTalk: on => talk.push(on) })
    v.say(['u1']); const old = a.onplaying; a.onplaying()
    v.say(['u2'])
    expect(a.plays).toEqual(['u1', 'u2']); expect(talk).toEqual([true, false])
    old(); expect(talk).toEqual([true, false])
    v.stop(); expect(a.paused).toBe(true); expect(a.onended).toBeNull()
  })
  it('реплика не озвучена, файл не загрузился или звук не дали — рот закрыт, ошибок нет', async () => {
    const a = fake(), talk = []
    const v = createGuideVoice({ el: () => a, onTalk: on => talk.push(on) })
    v.say(null); expect(a.plays).toEqual([])
    a.play = () => Promise.reject(new Error('NotAllowedError'))
    v.say(['u1']); await Promise.resolve(); await Promise.resolve()
    expect(talk).toEqual([])
  })
})

describe('вид проводника', () => {
  const place = guidePlace({ vw: 375, vh: 812, top: 90, bottom: 80, rect: { left: 130, top: 240, width: 110, height: 110 } })
  it('облачко: реплика, «Пропустить» и «Дальше»; XP — только на первом шаге и только начисленный', () => {
    const html = renderToStaticMarkup(<GuideBubble text="Это твоя память." place={place} first xp={28} cta="В ленту" />)
    expect(html).toContain('Это твоя память.'); expect(html).toContain('+28 XP за первую игру')
    expect(html).toMatch(/data-testid="intro-story-skip"[^>]*>Пропустить</); expect(html).toMatch(/data-testid="intro-story-next"[^>]*>Дальше</)
    expect(html).toContain('mgBubble--below'); expect(html).toContain('--mg-tail')
    expect(renderToStaticMarkup(<GuideBubble text="x" place={place} first xp={0} cta="В ленту" />)).not.toContain('intro-story-xp')
    expect(renderToStaticMarkup(<GuideBubble text="x" place={place} xp={28} cta="В ленту" />)).not.toContain('intro-story-xp')
  })
  it('последний шаг: одна кнопка «В ленту», пропускать нечего', () => {
    const html = renderToStaticMarkup(<GuideBubble text="x" place={place} last cta="В ленту" />)
    expect(html.match(/<button/g)).toHaveLength(1); expect(html).toMatch(/data-testid="intro-story-cta"[^>]*>В ленту</)
  })
  it('Пит — голова штатного маскота без туловища и хвоста, с дымкой; узлов немного', () => {
    const html = renderToStaticMarkup(<GuidePit />)
    expect(html).toContain('data-skin="kit"'); expect(html).toContain('data-part="head"'); expect(html).toContain('data-part="mouth"'); expect(html).toContain('cat-eyes')
    expect(html).not.toContain('data-part="body"'); expect(html).not.toContain('data-part="tail"')
    expect(html).toContain('mgWisp')
    expect(html.match(/<[a-z]/g).length).toBeLessThan(120)
  })
  it('проводник: диалог поверх вкладки, Пит не в кружке; до замера облачка нет', () => {
    const html = renderToStaticMarkup(<MemoryGuide story={story({ total: 0 })} onDone={() => {}} />)
    expect(html).toContain('data-testid="intro-story"'); expect(html).toContain('role="dialog"'); expect(html).toContain('data-testid="intro-story-pit"')
    expect(html).not.toContain('pitWin'); expect(html).not.toContain('<img')
    expect(html).toContain('data-talking="0"') // без звука рот закрыт
  })
  it('правила движения: без своего цикла кадров; слабое устройство и «меньше движения» — без полёта и бесконечных анимаций', () => {
    for (const f of ['./MemoryGuide.jsx', './GuidePit.jsx', './GuideBubble.jsx', './guideVoice.js']) expect(read(f)).not.toContain('requestAnimationFrame')
    const css = read('../../../styles/memory-guide.css')
    expect(css.match(/infinite/g).length).toBeLessThanOrEqual(9)
    expect(css).toMatch(/html\.weak-device \.mgFly, html\.weak-device \.mgRise \{ transition: none; \}/)
    expect(css).toMatch(/html\.weak-device \.mgPit, html\.weak-device \.mgHead \.cat-eyes, html\.weak-device \.mgWisp \{ animation: none; \}/)
    expect(css).toContain('prefers-reduced-motion: reduce')
    expect(css).not.toMatch(/transition:[^;]*(left|top|width|height)/) // геометрию не анимируем
  })
})
