import { useEffect, useRef, useState } from 'react'
import { readIntro } from '../../shared/lib/intro/introState.js'
import { getLevel, subscribeLevel } from '../../shared/lib/level/levelFeed.js'

// Уровень, по которому лента ставит фразы (этап 5 знакомства). Отдаётся, только когда уровень опирается на игру-знакомство
// (отметка result.levelAt, features/intro/introLevel.js) и в нём есть наблюдения: у остальных порядок ленты прежний
// (оценка уровня по одному поведению пока только копится — сигнал level_fit в статусе «собираем»).
// Дальше уровень живой: его двигают ответы и поведение в ленте (levelFeed), и порядок идёт за ним.

/** Уровень для порядка ленты или null */
export function fitLevel({ intro = readIntro(), level = getLevel() } = {}) {
  if (!intro?.result?.levelAt || !(level?.ear?.n > 0)) return null
  return level
}

const sameFit = (a, b) => a === b || (!!a && !!b && a.ear.level === b.ear.level && a.vocab.level === b.vocab.level)

/**
 * Уровень для порядка ленты с тем же правилом, что у карты памяти (feedKnowledge.latchRank): пока лента на экране, порядок не
 * трогаем (слайд под пальцем не пересоздаётся) — новый уровень берём, пока лента скрыта (вкладка «Память», урок) и при загрузке.
 */
export function useFitLevel(visible) {
  const [fit, setFit] = useState(() => fitLevel())
  useEffect(() => {
    if (visible) return undefined
    const take = () => setFit(prev => { const next = fitLevel(); return sameFit(prev, next) ? prev : next })
    take()
    return subscribeLevel(take)
  }, [visible])
  return fit
}

/**
 * Уровень только что появился (игра-знакомство сыграна, человек во вкладке «Память») — лента встаёт на первую фразу нового порядка.
 * Без этого круг держал бы фразу, на которой человек стоял до игры (FeedSwiper: «держу модуль»), а за ней шли бы её соседи по
 * новому порядку — слабому после трудной фразы достались бы остальные трудные, и только потом лёгкие. Дальше, когда уровень
 * просто меняется, лента ведёт себя как всегда: текущая фраза на месте, порядок меняется после неё.
 */
export function useFitJump(fit, ranked, jumpTo) {
  const prev = useRef(fit)
  useEffect(() => {
    const was = prev.current
    prev.current = fit
    if (!was && fit && ranked[0]) jumpTo(ranked[0].id)
  }, [fit]) // eslint-disable-line react-hooks/exhaustive-deps -- только в момент появления уровня; ranked этого же рендера уже посчитан с ним
}
