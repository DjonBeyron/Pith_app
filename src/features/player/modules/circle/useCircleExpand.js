import { useState, useRef, useEffect } from 'react'
import { getLessonMuted } from '../../lessonVolume.js'
import { overlayTarget } from './circleOverlay.js'
import { CIRCLE_ANIM_MS, moveHistoryRows } from './circleHistoryRows.js'

export { CIRCLE_ANIM_MS, CIRCLE_ANIM_EASE, moveHistoryRows } from './circleHistoryRows.js'

const EDGE_GAP = 24
const NO_VIDEO = { current: null } // кружок без <video> (нода scene): видео-ветки ниже пропускаются
const NO_DONE = { current: true }
const NOOP = () => {}

export function getSmallPx() {
  return Math.min(window.innerWidth * 0.5, 200)
}

// will-change живёт только на время анимации: после неё слой отпускается, и браузер перерастеризует кружок в итоговом
// масштабе (с вечным will-change картинка осталась бы размытой, растянутой из маленькой текстуры)
function releaseLayers(els) {
  els.forEach(el => { if (el) el.style.willChange = '' })
}
// Раскрытие кружка на весь экран по тапу и обратно (свайпом вниз или тапом
// по фону): геометрия анимации (куда расти, на сколько сдвинуть соседние
// сообщения — FLIP-техника через MutationObserver) + собственно состояние
// expanded/collapsing. Вынесено из CircleModule.jsx — там же остаются
// воспроизведение видео и звуковая логика (handlePlaying/handleEnded).
// Кружок сцены (SceneCircleView) берёт ту же механику без видео: vRef/doneFiredRef/stopRaf не нужны,
// а о раскрытии/закрытии сообщают onExpand/onCollapse (там — пуск/звук режиссёра сцены).
// onTrace(msg) — трасса решений по каждому тапу (кружок сцены: sceneTrace.js): раскрыть / свернуть (и почему) / пропущен (и почему),
// геометрия роста, свайп. Видео-кружок трассу не передаёт — NOOP
// overlay (необязательно, кружок Пита в чате финала-диалога) — раскрытый кружок ложится СЛОЕМ ПОВЕРХ ленты: летит в видимую часть ленты (между шапкой и нижней
// панелью), историю не сдвигает и следующую строку не обходит. Высота прокрутки и scrollTop ленты при этом не меняются (сдвиг строк вверх раздвигал
// scrollHeight перевёрнутой ленты на время раскрытия). По умолчанию — прежний рост на месте со сдвигом истории (уроки, видео-кружок)
export function useCircleExpand({
  wrapRef, vRef = NO_VIDEO, dims, bottomOffset, doneFiredRef = NO_DONE, stopRaf = NOOP, onDone, onExpand, onCollapse, onTrace = NOOP, overlay = false,
}) {
  const [expanded, setExpanded] = useState(false)
  const [collapsing, setCollapsing] = useState(false)
  const [expandTransform, setExpandTransform] = useState(null)
  const expandedRef   = useRef(false)
  const animatingRef  = useRef(false)
  const lastTapRef    = useRef(0)
  const expandWRef    = useRef(0)
  const halfGrowRef   = useRef(0)
  const prevRowsRef   = useRef([])
  const flipObserver  = useRef(null)
  const collapseTimer = useRef(null)
  const animRowsRef   = useRef([])
  const releaseTimer  = useRef(null)
  const touchStartY   = useRef(0)

  // Через время анимации снимаем will-change с кружка и анимированных строк
  function scheduleRelease() {
    if (releaseTimer.current) clearTimeout(releaseTimer.current)
    releaseTimer.current = setTimeout(() => {
      releaseTimer.current = null
      releaseLayers([wrapRef.current, ...animRowsRef.current])
      animRowsRef.current = []
    }, CIRCLE_ANIM_MS + 80)
  }
  function handleTap() {
    const now = performance.now()
    const sinceLast = lastTapRef.current ? `через ${Math.round(now - lastTapRef.current)} мс после прошлого` : 'первый'
    lastTapRef.current = now
    const skip = why => onTrace(`тап (${sinceLast}): пропущен — ${why}`)
    if (animatingRef.current || collapseTimer.current) return skip(animatingRef.current ? 'анимация раскрытия ещё идёт' : 'сворачивание ещё идёт')
    // Block tap while feed is animating new messages (190ms slide-in)
    const feedInner = wrapRef.current?.closest('.playerFeedInner')
    if (feedInner) {
      const busy = [feedInner, ...feedInner.querySelectorAll('.playerMsgRow')].filter(el => el.getAnimations().some(a => a.playState === 'running'))
      if (busy.length) return skip(`лента анимирует ${busy.length} эл. (${busy.map(el => el.className.split(' ')[0]).join(', ')})`)
    }
    if (expandedRef.current) { onTrace(`тап (${sinceLast}) по раскрытому → свернуть`); collapse('повторный тап'); return }

    const s = dims?.w ?? getSmallPx()
    const rect = wrapRef.current.getBoundingClientRect()
    const centerY = rect.top + s / 2
    // Границы раскрытия — рамка плеера, а не окно: на телефоне .lessonPlayer
    // и так во весь экран (цифры те же, что были), на десктопе плеер живёт в
    // «телефоне» 420px, и по окну кружок раздувался на весь монитор
    const stage = wrapRef.current.closest('.lessonPlayer')
    const box = stage ? stage.getBoundingClientRect() : null
    const boxLeft   = box?.left   ?? 0
    const boxTop    = box?.top    ?? 0
    const boxBottom = box?.bottom ?? window.innerHeight
    const boxWidth  = box?.width  ?? window.innerWidth

    if (overlay) { expandOver({ s, rect, boxLeft, boxTop, boxBottom, boxWidth, sinceLast }); return }
    const row = wrapRef.current.closest('.playerMsgRow')
    // Each .playerMsgRow is wrapped in a key-div; go up to playerFeedInner
    const inner = row?.closest('.playerFeedInner')
    const rowWrapper = row?.parentElement
    const nextWrapper = rowWrapper?.nextElementSibling
    const nextRow = nextWrapper?.querySelector('.playerMsgRow') ?? null
    let nextMsgTop = boxBottom
    if (nextRow) {
      const visualTop = nextRow.getBoundingClientRect().top
      if (visualTop <= boxBottom) {
        nextMsgTop = visualTop
      } else {
        const innerTop = inner ? inner.getBoundingClientRect().top : 0
        nextMsgTop = innerTop + (nextWrapper?.offsetTop ?? 0)
      }
    }
    const bottomLimit = Math.min(boxBottom - bottomOffset, nextMsgTop) - EDGE_GAP

    const expandW = boxWidth - EDGE_GAP * 2
    const ratio = expandW / s
    const ty = Math.min(0, bottomLimit - (centerY + expandW / 2))
    const visualLeft = rect.left - s * (ratio - 1) / 2
    const tx = boxLeft + EDGE_GAP - visualLeft
    const halfGrow = (expandW - s) / 2 - ty

    expandWRef.current = expandW
    halfGrowRef.current = halfGrow

    wrapRef.current.style.willChange = 'transform'
    if (inner) {
      const rows = [...inner.querySelectorAll('.playerMsgRow')]
      const idx = rows.indexOf(row)
      const prev = rows.slice(0, idx)
      prevRowsRef.current = prev
      animRowsRef.current = moveHistoryRows(prev, `translateY(-${halfGrow}px)`, { top: boxTop, bottom: boxBottom, spread: halfGrow })

      if (flipObserver.current) flipObserver.current.disconnect()
      flipObserver.current = new MutationObserver(() => {
        if (!expandedRef.current) return
        setTimeout(() => {
          if (!expandedRef.current) return
          prevRowsRef.current.forEach(el => {
            el.style.transition = 'none'
            el.style.transform = `translateY(-${halfGrowRef.current}px)`
          })
        }, 420)
      })
      flipObserver.current.observe(inner, { childList: true })
    }
    scheduleRelease()

    setExpandTransform(ty !== 0
      ? `translateX(${tx}px) translateY(${ty}px) scale(${ratio})`
      : `translateX(${tx}px) scale(${ratio})`)
    onTrace(`тап (${sinceLast}) → раскрыть: ${Math.round(s)}→${Math.round(expandW)} px (×${ratio.toFixed(2)}), tx=${Math.round(tx)} ty=${Math.round(ty)}, строк выше ${prevRowsRef.current.length}`)
    startExpanded()
  }

  // Слой поверх ленты: цель — видимая часть ленты, как можно ближе к своему месту; строки истории не трогаем
  function expandOver({ s, rect, boxLeft, boxTop, boxBottom, boxWidth, sinceLast }) {
    const t = overlayTarget({
      size: s, rect, box: { left: boxLeft, top: boxTop, bottom: boxBottom - bottomOffset, width: boxWidth },
      feed: wrapRef.current.closest('.playerFeed')?.getBoundingClientRect() ?? null, viewH: window.visualViewport?.height ?? window.innerHeight,
    })
    expandWRef.current = t.width
    halfGrowRef.current = 0
    prevRowsRef.current = []
    // will-change кружку не ставим: с ним слой остаётся текстурой МАЛЕНЬКОГО кружка, растянутой в 1,7 раза, и становится резким скачком уже после полёта; переход transform и так идёт на композиторе
    setExpandTransform(`translateX(${t.tx}px) translateY(${t.ty}px) scale(${t.ratio})`)
    onTrace(`тап (${sinceLast}) → раскрыть: ${Math.round(s)}→${Math.round(t.width)} px (×${t.ratio.toFixed(2)}), tx=${Math.round(t.tx)} ty=${Math.round(t.ty)}, слоем поверх ленты (видимая часть ${Math.round(t.top)}…${Math.round(t.bottom)})`)
    startExpanded()
  }

  function startExpanded() {
    setExpanded(true)
    expandedRef.current = true
    animatingRef.current = true
    setTimeout(() => { animatingRef.current = false }, 300)
    onExpand?.()

    const v = vRef.current
    if (v) {
      v.pause()
      v.loop = false
      v.currentTime = 0
    }

    setTimeout(() => {
      const v2 = vRef.current
      if (!v2 || !expandedRef.current) return
      v2.muted = getLessonMuted() // «без звука» в шапке урока — раскрытый кружок немой
      v2.play()
        .catch(err => {
          console.warn('CircleModule: unmuted play failed:', err.message)
          v2.muted = true
          v2.loop = true
          v2.play().catch(() => {})
        })
    }, 260)
  }

  function collapse(why) { // why — причина для трассы; из onClick подложки приходит событие → «тап по подложке»
    onTrace(`свернуть: ${typeof why === 'string' ? why : 'тап по подложке'}${expandedRef.current ? '' : ' (уже свёрнут)'}`)
    stopRaf()
    onCollapse?.()

    if (!doneFiredRef.current) {
      const v = vRef.current
      const watched = v?.duration ? v.currentTime / v.duration : 0
      if (watched >= 0.2) {
        doneFiredRef.current = true
        onDone?.()
      }
    }

    if (flipObserver.current) { flipObserver.current.disconnect(); flipObserver.current = null }
    if (wrapRef.current && !overlay) wrapRef.current.style.willChange = 'transform'
    const stage = wrapRef.current?.closest('.lessonPlayer')?.getBoundingClientRect()
    animRowsRef.current = moveHistoryRows(prevRowsRef.current, '', {
      top: stage?.top ?? 0, bottom: stage?.bottom ?? window.innerHeight, spread: halfGrowRef.current,
    })
    prevRowsRef.current = []
    scheduleRelease()

    expandedRef.current = false
    setExpanded(false)
    setCollapsing(true)
    if (collapseTimer.current) clearTimeout(collapseTimer.current)
    collapseTimer.current = setTimeout(() => {
      collapseTimer.current = null
      setCollapsing(false)
      setExpandTransform(null)
    }, 500)

    const v = vRef.current
    if (v) {
      v.loop = true
      v.muted = true
      v.currentTime = 0
      v.play().catch(() => {})
    }
  }

  function onTouchStart(e) { touchStartY.current = e.touches[0].clientY }
  function onTouchEnd(e) {
    const dy = e.changedTouches[0].clientY - touchStartY.current
    if (dy > 80) collapse(`свайп вниз ${Math.round(dy)} px`)
    else if (Math.abs(dy) > 24) onTrace(`касание со сдвигом ${Math.round(dy)} px (не свайп: порог 80)`)
  }

  useEffect(() => () => {
    stopRaf()
    if (collapseTimer.current) clearTimeout(collapseTimer.current)
    if (releaseTimer.current) clearTimeout(releaseTimer.current)
    if (flipObserver.current) { flipObserver.current.disconnect(); flipObserver.current = null }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return { expanded, collapsing, expandTransform, expandedRef, handleTap, collapse, onTouchStart, onTouchEnd }
}
