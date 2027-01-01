import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { isWeakDevice } from '../../../shared/lib/deviceTier.js'
import { createMouthDriver, setMouth } from '../../scene/v2/mouthDriver.js'
import { storyVoiceEl } from '../memoryStoryVoice.js'
import { guideSteps, GUIDE_TARGETS } from './guideSteps.js'
import { guidePlace, guideScroll, pickTarget, targetRoom, pitScale, PIT_W, PIT_H } from './guidePlace.js'
import { createGuideVoice } from './guideVoice.js'
import GuidePit from './GuidePit.jsx'
import GuideBubble from './GuideBubble.jsx'
import '../../../styles/memory-guide.css'

// Пит-проводник во вкладке «Моя память» — рассказ после первой игры (features/intro). Вместо окна с аватаром: голова Пита без туловища
// парит над вкладкой, перелетает дугой от места к месту, подсвечивает его и говорит реплику в облачке с хвостиком к себе.
//   story — useIntroFlow: { lines, voice, tail, cta }; ready — память вкладки загружена (места появились — перемерить); xp — XP за игру;
//   onDone — рассказ пройден или пропущен: Пит улетает к вкладке ленты, дальше человека ведут в ленту.
// Шаг листает человек («Дальше» или тап по экрану): звук прежней реплики останавливается. Цель меряем один раз на шаг (и по resize);
// перелёт — CSS-переход transform (ось X и ось Y — с разными кривыми, выходит дуга), своих циклов кадров нет.
// Слабое устройство и «меньше движения» — без полёта и бесконечных анимаций (html.weak-device / prefers-reduced-motion в стилях).
const LEAVE_MS = 520
const calm = () => isWeakDevice() || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)
const rectIn = sel => {
  const el = typeof document !== 'undefined' ? document.querySelector(sel) : null
  const r = el?.getBoundingClientRect()
  return r && r.width > 0 ? { el, left: r.left, top: r.top, width: r.width, height: r.height } : null
}
// Место шага: первое из кандидатов, что помещается рядом с Питом и облачком (room — сколько высоты есть; без него — первое найденное)
const rectOf = (key, room = Infinity) => (key ? pickTarget((GUIDE_TARGETS[key] ?? []).map(rectIn), room) : null)
const selOf = (el, key) => GUIDE_TARGETS[key].find(sel => el.matches(sel)) // тот же кандидат — перемерить после прокрутки
const px = n => `${Math.round(n)}px`
// Пит у кнопки вкладки: отсюда вылетает (learn) и сюда улетает (feed)
function atNav(key, vw, vh) {
  const r = rectOf(key), k = pitScale(vw, vh)
  return { x: (r ? r.left + r.width / 2 : vw / 2) - PIT_W * k / 2, y: (r ? r.top : vh) - PIT_H * k * 0.7, k }
}
const screen = () => (typeof window === 'undefined' ? { vw: 375, vh: 812 } : { vw: window.innerWidth, vh: window.innerHeight })

export default function MemoryGuide({ story, ready = true, xp = 0, onDone }) {
  const steps = useMemo(() => guideSteps(story), [story])
  const [i, setI] = useState(0)
  const [view, setView] = useState(null)   // что на экране: { i, place } — текст и место меняются одним кадром
  const [talking, setTalking] = useState(false)
  const [leaving, setLeaving] = useState(null) // Пит улетает: { x, y, k }
  const pitRef = useRef(null)
  const voice = useRef(null)
  const start = useState(() => { const s = screen(); return typeof document === 'undefined' ? null : atNav('learn', s.vw, s.vh) })[0]

  // Место шага: прокрутить вкладку, чтобы цель встала под шапкой, один раз замерить, расставить
  const measure = useCallback(() => {
    const { vw, vh } = screen()
    const nav = document.querySelector('.shellV2Nav')?.getBoundingClientRect()
    const bottom = nav ? Math.max(0, vh - nav.top) : 0
    const head = document.querySelector('.lrTop')?.getBoundingClientRect().bottom ?? 0
    const key = steps[i]?.target, k = pitScale(vw, vh)
    let r = rectOf(key, targetRoom({ vh, head, bottom, k }))
    const box = r?.el.closest('.lrScreen')
    if (r && box) {
      const by = guideScroll({ rect: r, vh, head, bottom, cur: box.scrollTop, max: box.scrollHeight - box.clientHeight, k })
      if (by) { box.scrollTop += by; r = rectIn(selOf(r.el, key)) ?? r }
    }
    setView({ i, place: guidePlace({ vw, vh, top: head, bottom, rect: r }) })
  }, [i, steps])
  useEffect(() => { const t = setTimeout(measure, 40); return () => clearTimeout(t) }, [measure, ready])
  useEffect(() => { window.addEventListener('resize', measure); return () => window.removeEventListener('resize', measure) }, [measure])

  // Голос и рот: рот двигается, только пока реплика действительно звучит
  useEffect(() => {
    const cat = () => pitRef.current?.querySelector('[data-part="cat"]')
    const mouth = createMouthDriver(v => setMouth(cat(), v))
    voice.current = createGuideVoice({ el: storyVoiceEl, onTalk: on => { if (on) mouth.start(); else mouth.stop(); setTalking(on) } })
    return () => { voice.current.stop(); mouth.stop(); voice.current = null }
  }, [])
  useEffect(() => { if (steps[i] && !leaving) voice.current?.say(steps[i].voice) }, [i, steps, leaving])

  const last = i >= steps.length - 1
  function finish() {
    if (leaving) return
    voice.current?.stop()
    const box = document.querySelector('.lrScreen'); if (box) box.scrollTop = 0
    const s = screen()
    setLeaving(atNav('feed', s.vw, s.vh))
    setTimeout(() => onDone?.(), calm() ? 0 : LEAVE_MS)
  }
  const next = () => { if (leaving) return; if (last) finish(); else setI(n => n + 1) }

  const step = steps[view?.i ?? 0], place = view?.place
  const pit = leaving ?? place?.pit ?? start ?? { x: 0, y: 0, k: 1 }
  const size = { width: px(PIT_W * pit.k), height: px(PIT_H * pit.k) }
  const ring = !leaving && place?.ring
  const node = (
    <div className={`mg${leaving ? ' mg--leave' : ''}${view ? '' : ' mg--start'}`} role="dialog" aria-label="Пит рассказывает о Памяти" data-testid="intro-story" data-step={step?.id} data-side={place?.side} onClick={last ? undefined : next}>
      <i className="mgRing" style={ring ? { left: px(ring.x), top: px(ring.y), width: px(ring.w), height: px(ring.h) } : { left: '50%', top: '50%', width: 0, height: 0 }} data-testid="intro-story-ring" aria-hidden="true" />
      {place && !leaving && <GuideBubble key={view.i} text={step.text} place={place} first={view.i === 0} last={view.i >= steps.length - 1} xp={xp} cta={story.cta} onNext={next} onSkip={finish} />}
      <div className="mgFly" style={{ transform: `translate3d(${px(pit.x)},0,0)` }}>
        <div className="mgRise" style={{ transform: `translate3d(0,${px(pit.y)},0)${leaving ? ' scale(0.25)' : ''}`, ...size }}>
          <div ref={pitRef} className={`mgPit${talking ? ' mgPit--talk' : ''}`} data-testid="intro-story-pit" data-talking={talking ? '1' : '0'}><GuidePit /></div>
        </div>
      </div>
    </div>
  )
  return typeof document === 'undefined' ? node : createPortal(node, document.body)
}
