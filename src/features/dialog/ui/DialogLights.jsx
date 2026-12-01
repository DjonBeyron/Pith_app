import { memo } from 'react'
import { HINT_LIMIT } from '../engine/dialogHints.js'

// Три огонька подсказок финала (как HintBar в чат-финале): огонёк гаснет, когда в ходе позвали Пита. Больше трёх — билет в этой попытке не выдаётся.
function DialogLights({ lights }) {
  return (
    <div className={`dlgLights${lights.over ? ' is-over' : ''}`} aria-label={lights.over ? 'Подсказок больше трёх — билет не будет получен' : `Подсказок осталось ${lights.left}`}>
      {Array.from({ length: HINT_LIMIT }, (_, i) => <span key={i} className={`dlgLight${i < lights.used ? ' is-used' : ''}`} />)}
    </div>
  )
}

export default memo(DialogLights)
