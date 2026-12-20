import { memo, useEffect, useRef, useState } from 'react'
import DialogPizzaBox from './DialogPizzaBox.jsx'
import DialogBought from './DialogBought.jsx'
import '../../../styles/dialog-pizza.css'
import '../../../styles/dialog-counter.css'

// Барная стойка перед Мией (владелец 2026-12-03): столешница видна сверху (широкая полоса, как пол и стол на фоне — камера смотрит чуть сверху), под ней кромка и фасад до низа экрана
// (фасад виден, когда панель микрофона уезжает). На столешнице по краям — предметы кафе: слева баночка для чаевых и чашка кофе, справа табличка «RING TO ORDER» и звонок (центр свободен — там Мия).
// Сцена начинается пустой (владелец 2026-12-04): wait — Мии ещё нет, звонок крупный и пульсирует; тап по нему (onRing) — звон, Мия выскакивает из-под стойки. Потом звонок — обычный предмет.
// Плоская векторная графика без контуров, как фон сцены. Кроме звонка тапы проходят сквозь.
function DialogCounter({ wait = false, call = false, pizza = false, bought = null, onRing }) { // bought — покупки сверх просьбы Пита ([{ key }], engine/dialogBought.js)
  // call — Мия убежала: звонок снова нажимается и зовёт её обратно // pizza — заказ готов: на столешнице коробка с пиццей (pizzaReady.js)
  // «Прожатие» звонка (владелец 2026-12-10): класс is-press держится с касания и ещё 150 мс после — быстрый тап успевает показать вжатие (:active на тач-экране гаснет раньше, а после звонка кнопка уже не is-wait)
  const [press, setPress] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const down = () => { clearTimeout(timer.current); setPress(true) }
  const up = () => { clearTimeout(timer.current); timer.current = setTimeout(() => setPress(false), 150) }
  return (
    <div className="dlgCounter">
      <svg className="dlgCounterItems dlgCounterItems--l" viewBox="0 0 82 56" width="82" height="56">
        <ellipse cx="15" cy="52" rx="13" ry="3" fill="#000" opacity="0.18" />
        <rect x="4" y="16" width="22" height="36" rx="5" fill="#dff1f4" opacity="0.85" />
        <rect x="3" y="11" width="24" height="7" rx="2.5" fill="#c7a26a" />
        <circle cx="11" cy="43" r="4" fill="#ffd257" /><circle cx="19" cy="45" r="4" fill="#f2b93b" /><circle cx="14" cy="36" r="4" fill="#ffd257" />
        <rect x="7" y="24" width="16" height="7" rx="1.5" fill="#fff" /><text x="15" y="29.6" fontSize="5.4" fontWeight="800" textAnchor="middle" fill="#6b4a2f" fontFamily="Montserrat, sans-serif">TIPS</text>
        <g transform="translate(50 52) scale(1.35) translate(-48 -52)">
        <ellipse cx="48" cy="52" rx="15" ry="3" fill="#000" opacity="0.18" />
        <ellipse cx="48" cy="50" rx="15" ry="3.2" fill="#f4f1ea" />
        <path d="M37 32 H59 V41 a9 9 0 0 1 -9 9 h-4 a9 9 0 0 1 -9 -9 Z" fill="#fff" /><path d="M59 35 h2.5 a4 4 0 0 1 0 8 H58" stroke="#fff" strokeWidth="2.6" fill="none" />
        <ellipse cx="48" cy="32.5" rx="10" ry="2.2" fill="#6b4226" />
        <path d="M44 26 q-3 -4 0 -8 M51 26 q3 -4 0 -8" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round" opacity="0.7" />
        </g>
      </svg>
      {/* Пол и горшок — в той же проекции, что столешница и предметы на ней (владелец 2026-12-10: «перспектива неверная»): камера смотрит чуть сверху, поверхности — ровные полосы без точки схода,
          круглое видно эллипсом (как блюдце и звонок). Пол — гладкая полоса с тенью от стойки, без досок («кирпичная» раскладка читалась стеной); у горшка виден верх с землёй и круглое дно */}
      <svg className="dlgFloor" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true">
        <rect width="100" height="20" fill="#6f5b4a" />
        <rect y="5" width="100" height="6" fill="#000" opacity="0.1" /><rect y="11" width="100" height="5" fill="#000" opacity="0.04" />
        <rect width="100" height="3" fill="#8d7560" /><rect y="3" width="100" height="2" fill="#000" opacity="0.2" />
      </svg>
      <svg className="dlgPlant" viewBox="0 0 70 230" aria-hidden="true">
        <ellipse cx="35" cy="222" rx="30" ry="6.5" fill="#000" opacity="0.24" />
        <path d="M11 192 L17 219 A18 5.5 0 0 0 53 219 L59 192 Z" fill="#c9683f" />
        <path d="M17 213 A18 5.5 0 0 0 53 213 L53 219 A18 5.5 0 0 1 17 219 Z" fill="#000" opacity="0.12" />
        <path d="M8 188 V195 A27 7 0 0 0 62 195 V188 Z" fill="#d9794d" />
        <ellipse cx="35" cy="188" rx="27" ry="7" fill="#e58a5c" /><ellipse cx="35" cy="188.5" rx="23" ry="5.4" fill="#4a3526" />
        <path d="M35 189 C35 150 36 90 35 30 M35 189 C31 150 24 120 18 96 M35 189 C40 150 48 118 54 94 M35 189 C30 168 22 154 20 142 M35 189 C41 168 49 154 52 142" stroke="#6b5a3e" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <g fill="#4d7d59"><ellipse cx="26" cy="54" rx="7" ry="14" transform="rotate(-32 26 54)" /><ellipse cx="24" cy="88" rx="7.5" ry="15" transform="rotate(-52 24 88)" /><ellipse cx="14" cy="92" rx="6.5" ry="13" transform="rotate(-18 14 92)" /><ellipse cx="33" cy="124" rx="7.5" ry="14" transform="rotate(-40 33 124)" /><ellipse cx="17" cy="140" rx="7" ry="13" transform="rotate(-68 17 140)" /></g>
        <g fill="#5f8f6a"><ellipse cx="45" cy="58" rx="7" ry="14" transform="rotate(32 45 58)" /><ellipse cx="47" cy="90" rx="7.5" ry="15" transform="rotate(52 47 90)" /><ellipse cx="57" cy="86" rx="6.5" ry="13" transform="rotate(20 57 86)" /><ellipse cx="39" cy="146" rx="7.5" ry="14" transform="rotate(38 39 146)" /><ellipse cx="54" cy="140" rx="7" ry="13" transform="rotate(66 54 140)" /></g>
        <g fill="#6fa27a"><ellipse cx="35" cy="26" rx="7.5" ry="17" /><ellipse cx="23" cy="74" rx="6.5" ry="13" transform="rotate(22 23 74)" /><ellipse cx="50" cy="72" rx="6.5" ry="13" transform="rotate(-18 50 72)" /><ellipse cx="35" cy="108" rx="7" ry="13" /><ellipse cx="28" cy="164" rx="6.5" ry="12" transform="rotate(-44 28 164)" /><ellipse cx="43" cy="166" rx="6.5" ry="12" transform="rotate(44 43 166)" /></g>
      </svg>
      {pizza && <DialogPizzaBox />}
      {bought?.length > 0 && <DialogBought items={bought} />}
      <div className="dlgCounterR">
        <svg className="dlgTent" viewBox="0 0 44 40" width="44" height="40">
          <ellipse cx="22" cy="37" rx="20" ry="3" fill="#000" opacity="0.18" />
          <path d="M3 37 L7 6 H37 L41 37 Z" fill="#fff8e8" /><path d="M7 6 H37 L38 12 H6 Z" fill="#ffd257" />
          <text x="22" y="22" fontSize="8" fontWeight="800" textAnchor="middle" fill="#3a2a1c" fontFamily="Montserrat, sans-serif">RING</text>
          <text x="22" y="31" fontSize="6" fontWeight="700" textAnchor="middle" fill="#7d5a3d" fontFamily="Montserrat, sans-serif">TO ORDER</text>
        </svg>
        <button type="button" className={`dlgBell${wait || call ? ' is-wait' : ''}${press ? ' is-press' : ''}`} onPointerDown={down} onPointerUp={up} onPointerCancel={up} onPointerLeave={up} onClick={onRing} disabled={!wait && !call} tabIndex={wait || call ? 0 : -1} aria-label="Ring to order — позвонить" data-testid="dialog-bell">
          <svg viewBox="0 0 34 30" width="100%" height="100%">
            <ellipse cx="17" cy="24.5" rx="16.5" ry="4.6" fill="#000" opacity="0.2" />
            <ellipse cx="17" cy="23" rx="15" ry="4.6" fill="#7b808d" /><ellipse cx="17" cy="21" rx="15" ry="4.6" fill="#a9aebb" />
            <path d="M5 20.5 a12 12.5 0 0 1 24 0 a12 3.6 0 0 1 -24 0 Z" fill="#e3e7ef" /><path d="M5 20.5 a12 3.6 0 0 0 24 0 a12 5.4 0 0 1 -24 0 Z" fill="#c4c9d5" />
            <path d="M9 16 a9 9.5 0 0 1 7 -7.5" stroke="#fff" strokeWidth="2.2" fill="none" strokeLinecap="round" />
            <rect x="15.6" y="3.5" width="2.8" height="5" fill="#8a8f9c" /><ellipse cx="17" cy="3.4" rx="3.2" ry="2.4" fill="#ffd257" /><ellipse cx="16.2" cy="2.8" rx="1.3" ry="0.8" fill="#fff" opacity="0.7" />
          </svg>
        </button>
      </div>
    </div>
  )
}

export default memo(DialogCounter)
