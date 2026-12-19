import { memo } from 'react'

// Пицца в коробке на стойке «Микафе»: появляется, когда заказ сделан целиком — см. pizzaReady.js. Рисунок в той же перспективе, что чашка и звонок на столешнице:
// камера чуть сверху — видна узкая крышка (трапеция: ближний край шире дальнего) и передняя стенка, под коробкой тень-эллипс. Плоская графика без контуров; 8 узлов.
// Коробка белая с красной стенкой (владелец 2026-12-19: крафтовая терялась на деревянной стойке) и крупнее прежней (88 × 49 вместо 72 × 40).
// Появление — тяжёлое падение сверху с ударом и отскоком (dlgPizzaDrop, dialog-pizza.css), один раз.
function DialogPizzaBox() {
  return (
    <svg className="dlgPizza" viewBox="0 0 72 40" width="88" height="49" aria-hidden="true" data-testid="dialog-pizza-box">
      <ellipse className="dlgPizzaShade" cx="36" cy="36.5" rx="35" ry="3.4" fill="#000" opacity="0.2" />
      <g className="dlgPizzaBody">
        <path d="M6 23 H66 V34.5 a2 2 0 0 1 -2 2 H8 a2 2 0 0 1 -2 -2 Z" fill="#d93a2b" />
        <path d="M11 10 H61 L66 23 H6 Z" fill="#f7f2e8" />
        <path d="M6 23 H66 V25 H6 Z" fill="#b82c20" />
        <ellipse cx="36" cy="16.6" rx="13" ry="4.4" fill="#ffd257" /><circle cx="31" cy="16.4" r="1.5" fill="#d93a2b" /><circle cx="37" cy="17.8" r="1.5" fill="#d93a2b" /><circle cx="41.5" cy="15.8" r="1.3" fill="#d93a2b" />
        <text x="36" y="33" fontSize="7" fontWeight="800" textAnchor="middle" fill="#fff" fontFamily="Montserrat, sans-serif">PIZZA</text>
      </g>
    </svg>
  )
}

export default memo(DialogPizzaBox)
