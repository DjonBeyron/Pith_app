import { memo } from 'react'
import { useDropSlot, dropStyle } from './useDropSlot.js'

// Покупки сверх просьбы Пита на стойке «Микафе» (engine/dialogBought.js): торт, кола, салат, кофе — крупные плоские предметы (44 px, владелец 2026-12-20: «крупность больше») в той же проекции, что остальное на столешнице
// (камера чуть сверху, под каждым тень). Каждый появляется, когда куплен, — тяжело падает сверху, как пицца (dialog-pizza.css). Тапы проходят сквозь.
const ART = {
  cake: <><path d="M4 22 L16 9 L28 22 Z" fill="#6b3f2a" /><path d="M4 22 H28 V28 H4 Z" fill="#f3d9b1" /><path d="M4 24.5 H28 V26.5 H4 Z" fill="#6b3f2a" /><path d="M16 9 L28 22 H22 Z" fill="#8a5538" /><circle cx="16" cy="8" r="2.6" fill="#e2483d" /></>,
  cola: <><path d="M9 10 H23 L21 29 H11 Z" fill="#d93a2b" /><path d="M9.6 14 H22.4 L22 17 H10 Z" fill="#fff" opacity="0.85" /><ellipse cx="16" cy="10" rx="7" ry="1.8" fill="#f7f2e8" /><path d="M18 10 L21 2" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" /></>,
  salad: <><ellipse cx="16" cy="17" rx="11" ry="5.5" fill="#6fa27a" /><circle cx="11" cy="15" r="3" fill="#8fc48f" /><circle cx="19" cy="14" r="3.2" fill="#5f8f6a" /><circle cx="15" cy="17" r="1.8" fill="#e2483d" /><circle cx="21" cy="17" r="1.5" fill="#ffd257" /><path d="M4 18 H28 a12 10 0 0 1 -24 0 Z" fill="#f4f1ea" /></>,
  coffee: <><path d="M8 12 H24 L22 29 H10 Z" fill="#f7f2e8" /><path d="M8.6 17 H23.4 L22.8 22 H9.2 Z" fill="#7d5a3d" /><path d="M7 9 H25 V12 H7 Z" fill="#3a2a1c" /><path d="M11 9 L12 6 H20 L21 9 Z" fill="#3a2a1c" /></>,
}

// Один предмет: падает, как коробка пиццы (те же числа и кадры dlgPizzaDrop; владелец 2026-12-20), со звуком удара в момент касания стола.
// Падают ПО ОЧЕРЕДИ (dropQueue.js, владелец 2026-12-21): место в очереди общее со всей стойкой — следующий предмет (и пицца) стартует, когда предыдущий упал и осел
function Item({ k, queue }) {
  const slot = useDropSlot(queue)
  return (
    <span className="dlgBoughtItem" data-item={k} style={dropStyle(slot)}>
      <i className="dlgBoughtShade" />
      <svg viewBox="0 0 32 32" width="44" height="44">{ART[k]}</svg>
    </span>
  )
}

function DialogBought({ items = [], queue }) {
  if (!items.length) return null
  return (
    <div className="dlgBought" aria-hidden="true" data-testid="dialog-bought">
      {items.filter(x => ART[x.key]).map(x => <Item key={x.key} k={x.key} queue={queue} />)}
    </div>
  )
}

export default memo(DialogBought)
