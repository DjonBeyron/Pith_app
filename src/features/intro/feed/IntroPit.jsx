import { memo, useImperativeHandle, useMemo, useRef } from 'react'
import { renderTree } from '../../scene/v2/renderTree.js'
import { buildMascot } from '../../scene/v2/sprites/mascot/mascotSprite.js'
import { applyMascotMouth } from '../../scene/v2/sprites/mascot/mascotMouth.js'
import '../../scene/v2/scene-v2.css'
import '../../scene/v2/scene-v2-cat.css'
import '../../scene/v2/scene-v2-pit.css'

// Пит крупным планом для слайда-«селфи» (знакомство в ленте): тот же векторный Пит, что в сценах и в игре «Встряхни память»
// (маскот 'kit' конструктора сцен), одна голова с плечами. Кадр ЗАМОРОЖЕН (scn--lite: ни дыхания, ни моргания, ни усов) —
// бесконечных анимаций нет; двигается только рот, и только когда хозяин зовёт ref.current.mouth(shape) (closed / half / open).
// React после монтажа его не перерисовывает (memo, пропсы стабильны).
export const PIT_VIEWBOX = '-4 6 194 236' // голова с ушами, плечи и грудь; низ уходит под блок фразы

function IntroPit({ ref = null }) {
  const host = useRef(null)
  const cat = useMemo(() => renderTree(buildMascot('kit', { face: 'base', flip: false })), [])
  useImperativeHandle(ref, () => ({
    mouth(shape) { const el = host.current?.querySelector('[data-part="cat"]'); if (el) applyMascotMouth(el, shape) },
  }), [])
  return (
    <div ref={host} className="scn scn--v2 scn--lite introPit" aria-hidden="true" data-testid="intro-pit">
      <svg viewBox={PIT_VIEWBOX} className="introPitSvg" preserveAspectRatio="xMidYMin meet">
        <g className="scn-cat">{cat}</g>
      </svg>
    </div>
  )
}

export default memo(IntroPit)
