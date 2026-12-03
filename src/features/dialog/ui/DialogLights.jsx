import { memo } from 'react'

// Три звезды финала: загораются за то, что ученик смог сам (1 — первый понятый ответ, 2 — целевая фраза без готового образца Пита, 3 — перенос без образца).
// За подсказку звёзды не гаснут — просто не загораются. Имя файла прежнее (DialogLights), чтобы не трогать импорты.
const STAR_PATH = 'M12 2.5l2.9 6.1 6.6.9-4.8 4.6 1.2 6.6L12 17.5l-5.9 3.2 1.2-6.6L2.5 9.5l6.6-.9z'

function DialogLights({ stars }) {
  const list = stars?.list || [false, false, false]
  return (
    <div className="dlgStars" role="img" aria-label={`Звёзд: ${stars?.count || 0} из 3`}>
      {list.map((on, i) => (
        <svg key={i} className={`dlgStar${on ? ' is-on' : ''}`} viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
          <path d={STAR_PATH} strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
      ))}
    </div>
  )
}

export default memo(DialogLights)
