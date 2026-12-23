// Очередь падений предметов на стойку «Микафе» (владелец 2026-12-21: «салат падает вместе с пиццей — нужно по очереди, строго для всех падающих предметов»).
// Один предмет падает DROP_MS (кадры dlgPizzaDrop, dialog-pizza.css: падение, удар на HIT_AT, отскок, осадка). Следующий стартует не раньше, чем предыдущий упал и осел, плюс DROP_GAP.
// Задержка анимации (CSS-переменная --drop-delay) и момент звука удара считаются здесь же, из одного числа: звук = delay + DROP_MS × HIT_AT.
export const DROP_WAIT = 450, DROP_MS = 1000, HIT_AT = 0.46, DROP_GAP = 220 // пауза до первого падения, длина анимации, доля до удара о стол (те же числа в dialog-pizza.css), зазор между предметами

/** Очередь одной сцены: claim(now) занимает ближайшее свободное место (wait — пауза перед падением) и возвращает { delay, hit } в мс от now (delay — старт падения, hit — удар о стол). */
export function createDropQueue() {
  let free = 0 // момент (мс), с которого можно начинать следующее падение
  return {
    claim(now, wait = DROP_WAIT) {
      const start = Math.max(now + wait, free)
      free = start + DROP_MS + DROP_GAP
      const delay = Math.round(start - now)
      return { delay, hit: Math.round(delay + DROP_MS * HIT_AT) }
    },
  }
}
