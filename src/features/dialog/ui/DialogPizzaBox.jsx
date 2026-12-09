import { memo } from 'react'

// Пицца в коробке на стойке «Микафе»: появляется, когда ученик выбрал пиццу (размер, вкус) — см. pizzaReady.js. Рисунок в той же перспективе, что чашка и звонок на столешнице:
// камера чуть сверху — видна узкая крышка (трапеция: ближний край шире дальнего) и передняя стенка, под коробкой тень-эллипс. Плоская графика без контуров; 6 узлов, анимаций нет
// (появление — popSpringIn один раз, dialog-pizza.css).
function DialogPizzaBox() {
  return (
    <svg className="dlgPizza" viewBox="0 0 72 40" width="72" height="40" aria-hidden="true" data-testid="dialog-pizza-box">
      <ellipse cx="36" cy="36.5" rx="35" ry="3.4" fill="#000" opacity="0.18" />
      <path d="M6 23 H66 V34.5 a2 2 0 0 1 -2 2 H8 a2 2 0 0 1 -2 -2 Z" fill="#b07a45" />
      <path d="M11 10 H61 L66 23 H6 Z" fill="#d9a86c" />
      <ellipse cx="36" cy="16.6" rx="13" ry="4.4" fill="#fff3dc" /><circle cx="31" cy="16.4" r="1.5" fill="#d9503f" /><circle cx="37" cy="17.8" r="1.5" fill="#d9503f" /><circle cx="41.5" cy="15.8" r="1.3" fill="#d9503f" />
      <text x="36" y="32" fontSize="7" fontWeight="800" textAnchor="middle" fill="#fff3dc" fontFamily="Montserrat, sans-serif">PIZZA</text>
    </svg>
  )
}

export default memo(DialogPizzaBox)
