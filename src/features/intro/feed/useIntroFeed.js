import { useCallback, useMemo, useRef, useState } from 'react'
import { INTRO_SLIDE_ID, SLIDES_BEFORE, introModule, withIntroSlide } from './introFeed.js'

const isVideo = id => !!id && !String(id).includes(':') // посты («post:…») и слайд Пита роликами не считаются

// Знакомство в ленте: куда встаёт слайд Пита, какой ролик новичка по счёту (для подсказок первых трёх) и плашка «Пит ждёт».
//   intro — useIntroFlow().feed: { warm, slide, plate }; videos — ролики ленты; mixed — они же с постами (features/posts).
// Лента сообщает о смене слайда (onSlide зовёт FeedTab); счёт просмотренных роликов подстраивается прямо в рендере (паттерн
// «состояние от пропсов»): так засчитывается и ролик, на котором человек уже стоял, когда пришёл ответ «игра собирается».
// Без эффектов и таймеров. Роликов меньше трёх — слайд встаёт после последнего; роликов нет совсем — лента из одного слайда Пита.
// → { list, onSlide(id), coachIndex(id) → 0…2 | -1, plate: { onPlay } | null, warm }
export function useIntroFeed(intro, videos, mixed) {
  const slide = intro?.slide ?? null, warm = !!intro?.warm
  const [cur, setCur] = useState(null)        // слайд на экране
  const [seen, setSeen] = useState([])        // ролики, которые человек видел до слайда Пита (по порядку)
  const [anchor, setAnchor] = useState(null)  // ролик, после которого стоит слайд Пита
  const need = Math.min(SLIDES_BEFORE, videos?.length ?? 0)
  if ((warm || slide) && !anchor && isVideo(cur)) {
    const next = seen.includes(cur) ? seen : [...seen, cur]
    if (next !== seen) setSeen(next)
    if (slide && need > 0 && next.length >= need) setAnchor(cur) // третий ролик на экране — слайд Пита встаёт сразу за ним
  }
  const box = useRef({ slide, cur })
  box.current = { slide, cur } // eslint-disable-line react-hooks/refs -- свежие значения для обработчика смены слайда

  const onSlide = useCallback(id => {
    const b = box.current
    if (!id || id === b.cur) return
    setCur(id)
    if (id === INTRO_SLIDE_ID) b.slide?.onShown?.()
    else if (b.cur === INTRO_SLIDE_ID && b.slide && b.slide.variant !== 'later') b.slide.onPassed?.() // пролистал, не ответив: это «позже»
  }, [])

  const mod = useMemo(() => (slide && anchor ? introModule(slide) : null), [slide, anchor])
  const base = warm ? videos : mixed // тихий режим: постов между первыми роликами нет
  const lone = useMemo(() => (slide && !videos?.length ? [introModule(slide)] : null), [slide, videos]) // роликов нет вовсе (приложение без модулей)
  const withPit = useMemo(() => withIntroSlide(base, anchor, mod), [base, anchor, mod])
  const coachIndex = useCallback(id => (warm ? seen.indexOf(id) : -1), [warm, seen])
  return { list: lone ?? withPit, onSlide, coachIndex, warm, plate: intro?.plate && cur !== INTRO_SLIDE_ID ? intro.plate : null }
}
