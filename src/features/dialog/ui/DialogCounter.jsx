import { memo } from 'react'

// Барная стойка перед Мией (владелец 2026-12-03): столешница видна сверху (широкая полоса, как пол и стол на фоне — камера смотрит чуть сверху), под ней кромка и фасад до низа экрана
// (фасад виден, когда панель микрофона уезжает). На столешнице по краям — предметы кафе: слева баночка для чаевых и чашка кофе, справа табличка «RING TO ORDER» и звонок (центр свободен — там Мия).
// Сцена начинается пустой (владелец 2026-12-04): wait — Мии ещё нет, звонок крупный и пульсирует; тап по нему (onRing) — звон, Мия выскакивает из-под стойки. Потом звонок — обычный предмет.
// Плоская векторная графика без контуров, как фон сцены. Кроме звонка тапы проходят сквозь.
function DialogCounter({ wait = false, onRing }) {
  return (
    <div className="dlgCounter">
      <svg className="dlgCounterItems dlgCounterItems--l" viewBox="0 0 66 56" width="66" height="56">
        <ellipse cx="15" cy="52" rx="13" ry="3" fill="#000" opacity="0.18" />
        <rect x="4" y="16" width="22" height="36" rx="5" fill="#dff1f4" opacity="0.85" />
        <rect x="3" y="11" width="24" height="7" rx="2.5" fill="#c7a26a" />
        <circle cx="11" cy="43" r="4" fill="#ffd257" /><circle cx="19" cy="45" r="4" fill="#f2b93b" /><circle cx="14" cy="36" r="4" fill="#ffd257" />
        <rect x="7" y="24" width="16" height="7" rx="1.5" fill="#fff" /><text x="15" y="29.6" fontSize="5.4" fontWeight="800" textAnchor="middle" fill="#6b4a2f" fontFamily="Montserrat, sans-serif">TIPS</text>
        <ellipse cx="48" cy="52" rx="15" ry="3" fill="#000" opacity="0.18" />
        <ellipse cx="48" cy="50" rx="15" ry="3.2" fill="#f4f1ea" />
        <path d="M37 32 H59 V41 a9 9 0 0 1 -9 9 h-4 a9 9 0 0 1 -9 -9 Z" fill="#fff" /><path d="M59 35 h2.5 a4 4 0 0 1 0 8 H58" stroke="#fff" strokeWidth="2.6" fill="none" />
        <ellipse cx="48" cy="32.5" rx="10" ry="2.2" fill="#6b4226" />
        <path d="M44 26 q-3 -4 0 -8 M51 26 q3 -4 0 -8" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round" opacity="0.7" />
      </svg>
      <div className="dlgCounterR">
        <svg className="dlgTent" viewBox="0 0 44 40" width="44" height="40">
          <ellipse cx="22" cy="37" rx="20" ry="3" fill="#000" opacity="0.18" />
          <path d="M3 37 L7 6 H37 L41 37 Z" fill="#fff8e8" /><path d="M7 6 H37 L38 12 H6 Z" fill="#ffd257" />
          <text x="22" y="22" fontSize="8" fontWeight="800" textAnchor="middle" fill="#3a2a1c" fontFamily="Montserrat, sans-serif">RING</text>
          <text x="22" y="31" fontSize="6" fontWeight="700" textAnchor="middle" fill="#7d5a3d" fontFamily="Montserrat, sans-serif">TO ORDER</text>
        </svg>
        <button type="button" className={`dlgBell${wait ? ' is-wait' : ''}`} onClick={onRing} disabled={!wait} tabIndex={wait ? 0 : -1} aria-label="Ring to order — позвонить" data-testid="dialog-bell">
          <svg viewBox="0 0 34 28" width="100%" height="100%">
            <ellipse cx="17" cy="25" rx="16" ry="3" fill="#000" opacity="0.2" />
            <rect x="2" y="19" width="30" height="6" rx="3" fill="#8a8f9c" />
            <path d="M4 19 a13 13 0 0 1 26 0 Z" fill="#e3e7ef" /><path d="M8 16 a9.5 9.5 0 0 1 8 -9" stroke="#fff" strokeWidth="2.2" fill="none" strokeLinecap="round" />
            <rect x="15.5" y="2.5" width="3" height="4.5" fill="#8a8f9c" /><circle cx="17" cy="2.6" r="2.6" fill="#ffd257" />
          </svg>
        </button>
      </div>
    </div>
  )
}

export default memo(DialogCounter)
