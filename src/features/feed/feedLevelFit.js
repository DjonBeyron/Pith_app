import { useEffect, useRef, useState } from 'react'
import { readIntro } from '../../shared/lib/intro/introState.js'
import { getLevel, subscribeLevel } from '../../shared/lib/level/levelFeed.js'

// Уровень, по которому лента ставит фразы. Действует у всех, у кого в профиле уровня есть данные (решение владельца 2026-12-29:
// «все будут новые, это не страшно») — хотя бы одно наблюдение по оси слуха: игра-знакомство, ответы в заданиях, поведение в ленте
// (shared/lib/level/). Уровня нет или он ещё пуст — null, порядок ленты прежний.
// Уровень живой: его двигают ответы и поведение, и порядок идёт за ним.

/** Уровень для порядка ленты или null (данных нет) */
export function fitLevel({ level = getLevel() } = {}) {
  return level?.ear?.n > 0 ? level : null
}

/** Когда уровень игры-знакомства учтён (features/intro/introLevel.js: отметка result.levelAt); 0 — не учтён */
export const introLevelAt = (intro = readIntro()) => intro?.result?.levelAt || 0

export const JUMP_FRESH_MS = 10 * 60 * 1000 // игра сыграна не раньше, чем столько назад, — «только что» (рассказ Пита идёт около полуминуты)

const sameLevel = (a, b) => a === b || (!!a && !!b && a.ear.level === b.ear.level && a.vocab.level === b.vocab.level)

/**
 * Уровень для порядка ленты с тем же правилом, что у карты памяти (feedKnowledge.latchRank): пока лента на экране, порядок не
 * трогаем (слайд под пальцем не пересоздаётся) — новый уровень берём, пока лента скрыта (вкладка «Память», урок) и при загрузке.
 * → { fit, introAt }: introAt — отметка «уровень игры-знакомства учтён» на тот же момент (для useFitJump)
 */
export function useFitLevel(visible) {
  const [state, setState] = useState(() => ({ fit: fitLevel(), introAt: introLevelAt() }))
  useEffect(() => {
    if (visible) return undefined
    const take = () => setState(prev => { const fit = fitLevel(), introAt = introLevelAt(); return sameLevel(prev.fit, fit) && prev.introAt === introAt ? prev : { fit, introAt } })
    take()
    return subscribeLevel(take)
  }, [visible])
  return state
}

/**
 * Игра-знакомство только что сыграна (человек во вкладке «Память», уровень игры учтён) — лента встаёт на первую фразу нового порядка.
 * Без этого круг держал бы фразу, на которой человек стоял до игры (FeedSwiper: «держу модуль»), а за ней шли бы её соседи по
 * новому порядку — слабому после трудной фразы достались бы остальные трудные, и только потом лёгкие.
 * Отметка должна быть свежей (JUMP_FRESH_MS): знакомство, пройденное раньше на другом устройстве, ленту не дёргает.
 * Только этот случай: в обычной сессии, когда уровень появляется или меняется от ответов и поведения, лента ведёт себя как всегда —
 * текущая фраза на месте, порядок меняется после неё.
 */
export function useFitJump(introAt, ranked, jumpTo) {
  const prev = useRef(introAt)
  useEffect(() => {
    const was = prev.current
    prev.current = introAt
    if (!was && introAt && Date.now() - introAt < JUMP_FRESH_MS && ranked[0]) jumpTo(ranked[0].id)
  }, [introAt]) // eslint-disable-line react-hooks/exhaustive-deps -- только в момент, когда уровень игры учтён; ranked этого же рендера уже посчитан с ним
}
