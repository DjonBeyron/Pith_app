// Рот Пита на слайде-«селфи», пока звучит приглашение: простой цикл форм по таймеру (без requestAnimationFrame, анализатора звука
// и наблюдателей). Форма пишется прямо в узлы рта (draw) и только когда сменилась. stop() закрывает рот и снимает таймер.
export const MOUTH_STEP_MS = 140
export const MOUTH_CYCLE = ['half', 'open', 'half', 'closed', 'open', 'half', 'closed'] // не ровное «открыл-закрыл»: похоже на речь

export function createPitMouth({ draw, timers = globalThis, stepMs = MOUTH_STEP_MS }) {
  let id = 0, i = 0, shown = 'closed'
  const set = shape => { if (shape !== shown) { shown = shape; draw(shape) } }
  return {
    start() {
      if (id) return
      i = 0
      id = timers.setInterval(() => { set(MOUTH_CYCLE[i % MOUTH_CYCLE.length]); i += 1 }, stepMs)
    },
    stop() {
      if (id) { timers.clearInterval(id); id = 0 }
      set('closed')
    },
    running: () => !!id,
  }
}
