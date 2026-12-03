import { memo } from 'react'

// Барная стойка перед Мией (владелец 2026-12-03): столешница видна сверху (широкая полоса, как пол и стол на фоне — камера смотрит чуть сверху), под ней кромка и фасад до низа экрана
// (фасад виден, когда панель микрофона уезжает). На столешнице по краям — предметы кафе: баночка для чаевых и звонок слева, меню-табличка и чашка кофе справа (центр свободен — там Мия).
// Плоская векторная графика без контуров, как фон сцены. Статика: ни анимаций, ни слушателей; тапы проходят сквозь.
function DialogCounter() {
  return (
    <div className="dlgCounter" aria-hidden="true">
      <svg className="dlgCounterItems dlgCounterItems--l" viewBox="0 0 66 56" width="66" height="56">
        <ellipse cx="15" cy="52" rx="13" ry="3" fill="#000" opacity="0.18" />
        <rect x="4" y="16" width="22" height="36" rx="5" fill="#dff1f4" opacity="0.85" />
        <rect x="3" y="11" width="24" height="7" rx="2.5" fill="#c7a26a" />
        <circle cx="11" cy="43" r="4" fill="#ffd257" /><circle cx="19" cy="45" r="4" fill="#f2b93b" /><circle cx="14" cy="36" r="4" fill="#ffd257" />
        <rect x="7" y="24" width="16" height="7" rx="1.5" fill="#fff" /><text x="15" y="29.6" fontSize="5.4" fontWeight="800" textAnchor="middle" fill="#6b4a2f" fontFamily="Montserrat, sans-serif">TIPS</text>
        <ellipse cx="48" cy="52" rx="15" ry="3" fill="#000" opacity="0.18" />
        <rect x="34" y="47" width="28" height="5" rx="2.5" fill="#8a8f9c" />
        <path d="M36 47 a12 12 0 0 1 24 0 Z" fill="#d9dde6" /><path d="M40 44 a8.5 8.5 0 0 1 7 -8" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />
        <rect x="46.5" y="31" width="3" height="5" fill="#8a8f9c" /><circle cx="48" cy="30" r="3" fill="#b9bfcc" />
      </svg>
      <svg className="dlgCounterItems dlgCounterItems--r" viewBox="0 0 66 56" width="66" height="56">
        <ellipse cx="17" cy="52" rx="14" ry="3" fill="#000" opacity="0.18" />
        <path d="M5 52 L10 12 H24 L29 52 Z" fill="#2f3542" /><rect x="10.5" y="16" width="13" height="2.4" rx="1.2" fill="#ffd257" />
        <rect x="11" y="22" width="12" height="1.8" rx="0.9" fill="#aeb4c2" /><rect x="10.5" y="27" width="13" height="1.8" rx="0.9" fill="#aeb4c2" /><rect x="10" y="32" width="14" height="1.8" rx="0.9" fill="#aeb4c2" /><rect x="9.5" y="37" width="10" height="1.8" rx="0.9" fill="#aeb4c2" />
        <ellipse cx="48" cy="52" rx="15" ry="3" fill="#000" opacity="0.18" />
        <ellipse cx="48" cy="50" rx="15" ry="3.2" fill="#f4f1ea" />
        <path d="M37 32 H59 V41 a9 9 0 0 1 -9 9 h-4 a9 9 0 0 1 -9 -9 Z" fill="#fff" /><path d="M59 35 h2.5 a4 4 0 0 1 0 8 H58" stroke="#fff" strokeWidth="2.6" fill="none" />
        <ellipse cx="48" cy="32.5" rx="10" ry="2.2" fill="#6b4226" />
        <path d="M44 26 q-3 -4 0 -8 M51 26 q3 -4 0 -8" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round" opacity="0.7" />
      </svg>
    </div>
  )
}

export default memo(DialogCounter)
