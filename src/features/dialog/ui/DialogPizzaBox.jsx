import { memo } from 'react'
import { useDropSlot, dropStyle } from './useDropSlot.js'

// Пицца в коробке на стойке «Микафе»: появляется под прощальную реплику Мии — см. pizzaReady.js. Рисунок в той же перспективе, что столешница:
// камера чуть сверху — видна узкая крышка (трапеция: ближний край шире дальнего) и передняя стенка, под коробкой тень.
// Коробка белая с красной стенкой (владелец 2026-12-19: крафтовая терялась на деревянной стойке) и крупнее прежней.
// Появление — тяжёлое падение сверху с ударом и отскоком (dlgPizzaDrop, dialog-pizza.css), один раз, со звуком удара (bellSound.pizzaThud) в момент касания стола.
// Владелец 2026-12-23: падает с началом прощальной реплики, без паузы DROP_WAIT (прежняя пауза 2026-12-20 нужна была, пока пицца падала на смене хода); анимируются обычные блоки, а не группы внутри svg.
// Падает в очереди общих падений стойки (dropQueue.js, владелец 2026-12-21: пицца падает после покупок, не вместе с ними); задержка — через --drop-delay.
// taking — диалог закончен, ученик забирает пиццу (pizzaTake.js): коробка уезжает со стойки вниз, к зрителю (dlgPizzaTake, dialog-pizza.css).
// asking — диалог закончен, коробка ждёт тапа: пульсирует и нажимается (onTake — в касании: звук чата, chatAudioBack.js).
function DialogPizzaBox({ queue, taking = false, asking = false, onTake = null }) {
  const slot = useDropSlot(queue, 0) // без паузы: падает вместе с началом прощальной реплики, удар и звук — через 460 мс
  return (
    <div className={`dlgPizza${taking ? ' is-taking' : ''}${asking ? ' is-ask' : ''}`} style={dropStyle(slot)} aria-hidden={asking ? undefined : 'true'} role={asking ? 'button' : undefined} aria-label={asking ? 'Забрать пиццу' : undefined} onClick={asking ? onTake : undefined} data-testid="dialog-pizza-box">
      <i className="dlgPizzaShade" />
      <svg className="dlgPizzaBody" viewBox="0 0 72 40" width="88" height="49">
        <path d="M6 23 H66 V34.5 a2 2 0 0 1 -2 2 H8 a2 2 0 0 1 -2 -2 Z" fill="#d93a2b" />
        <path d="M11 10 H61 L66 23 H6 Z" fill="#f7f2e8" />
        <path d="M6 23 H66 V25 H6 Z" fill="#b82c20" />
        <ellipse cx="36" cy="16.6" rx="13" ry="4.4" fill="#ffd257" /><circle cx="31" cy="16.4" r="1.5" fill="#d93a2b" /><circle cx="37" cy="17.8" r="1.5" fill="#d93a2b" /><circle cx="41.5" cy="15.8" r="1.3" fill="#d93a2b" />
        <text x="36" y="33" fontSize="7" fontWeight="800" textAnchor="middle" fill="#fff" fontFamily="Montserrat, sans-serif">PIZZA</text>
      </svg>
    </div>
  )
}

export default memo(DialogPizzaBox)
