import { useLayoutEffect, useRef } from 'react'

// Непрерывность Мии между репликами (владелец 2026-12-23: «голова слегка дёргается при переходе от реплики к реплике»). Сцена Мии пересоздаётся на каждую
// реплику (key в DialogScreen), и CSS-анимации покоя начинались с нуля: голова прыгала в крайнюю точку покачивания (−1,4°), глаза и дыхание — тоже.
// Старая сцена при уходе запоминает фазу каждой анимации и амплитуду кивка (--talk), новая — продолжает с того же кадра. Сцену покоя не замораживаем
// (SceneRenderer keepIdle), иначе продолжать было бы нечего.
const PARTS = ['cat-head', 'cat-body', 'cat-eyes', 'cat-tail']
let kept = null

const animsOf = cat => PARTS.flatMap(part => (cat.querySelector(`.${part}`)?.getAnimations?.() ?? []).map(a => ({ key: `${part}:${a.animationName}`, a })))

export function saveIdle(cat) {
  if (!cat) return
  const times = new Map(animsOf(cat).map(({ key, a }) => [key, a.currentTime]))
  kept = times.size ? { times, talk: parseFloat(getComputedStyle(cat).getPropertyValue('--talk')) || 0 } : null
}

export function restoreIdle(cat) {
  if (!cat || !kept) return
  for (const { key, a } of animsOf(cat)) { const t = kept.times.get(key); if (t != null) a.currentTime = t }
  if (kept.talk > 0.01) { // кивок доигрывает и гаснет плавно (transition из scene-v2-cat.css), а не обрывается
    cat.style.transition = 'none'
    cat.style.setProperty('--talk', String(kept.talk))
    getComputedStyle(cat).getPropertyValue('--talk')
    cat.style.transition = ''
    cat.style.removeProperty('--talk')
  }
  kept = null
}

/** ref на любой узел внутри сцены (.scn) — дальше хук сам переносит фазу покоя между соседними сценами */
export function useIdleCarry() {
  const mark = useRef(null)
  useLayoutEffect(() => {
    const cat = mark.current?.closest('.scn')?.querySelector('.scn-cat')
    restoreIdle(cat)
    return () => saveIdle(cat)
  }, [])
  return mark
}
