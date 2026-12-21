import { memo } from 'react'

// Чашка кофе на задней полке стойки (владелец 2026-12-21: «убрать на задний план, мельче, не мешает покупкам»): стоит у дальней кромки столешницы, левее мест для покупок, чуть приглушена (дальше от камеры).
// Пар — три мягкие струйки (CSS, dialog-counter.css): медленно поднимаются, расходятся и тают; transform/opacity. На слабом устройстве и при reduced-motion — без анимации, одна еле заметная струйка.
function DialogCup() {
  return (
    <div className="dlgCup" aria-hidden="true">
      <svg viewBox="33 14 31 39" width="24" height="30">
        <ellipse cx="48" cy="52" rx="14" ry="2.6" fill="#000" opacity="0.14" />
        <ellipse cx="48" cy="50" rx="14" ry="3" fill="#ebe6da" />
        <path d="M37 32 H59 V41 a9 9 0 0 1 -9 9 h-4 a9 9 0 0 1 -9 -9 Z" fill="#f1ede4" /><path d="M59 35 h2.5 a4 4 0 0 1 0 8 H58" stroke="#f1ede4" strokeWidth="2.6" fill="none" />
        <ellipse cx="48" cy="32.5" rx="10" ry="2.2" fill="#5d3920" />
      </svg>
      <span className="dlgSteam"><i /><i /><i /></span>
    </div>
  )
}

export default memo(DialogCup)
