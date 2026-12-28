import { memo } from 'react'
import PitAvatar from '../../../shared/ui/PitAvatar.jsx'

// «Картинка» правил в чате перед сценой (владелец: «Пит отправляет кусок визуальный в виде фотки — что есть подсказки, как обратиться к Питу»): схема экрана сценки —
// три звезды (дошёл до конца, принёс что просили, без подсказок), аватар Пита в углу (тап — чат), кнопка «Пит, помоги», микрофон. Рисуется кодом из тех же классов, что и сам экран; не кнопка.
function DialogRulesCard({ place = null }) {
  const at = `за ${place?.acc || 'сцену'}`
  return (
    <div className="dlgRules" aria-label={`Схема экрана: три звезды ${at}, аватар Пита, кнопка «Пит, помоги»`} role="img">
      <div className="dlgRulesTop">
        <span className="dlgStars">{[true, false, false].map((on, i) => (
          <svg key={i} className={`dlgStar${on ? ' is-on' : ''}`} viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 2.5l2.9 6.1 6.6.9-4.8 4.6 1.2 6.6L12 17.5l-5.9 3.2 1.2-6.6L2.5 9.5l6.6-.9z" strokeWidth="1.8" strokeLinejoin="round" /></svg>
        ))}</span>
        <span className="dlgRulesNote dlgRulesNote--l">звёзды {at}</span>
        <span className="dlgRulesAva"><PitAvatar size={34} /></span>
      </div>
      <p className="dlgRulesArrow">тап по Питу — откроется наш чат ↑</p>
      <div className="dlgRulesChat">
        <div className="playerMsgRow playerMsgRowRight"><div className="playerMsgBubble playerMsgBubble--response"><p className="playerText">Пит, помоги</p></div></div>
        <div className="playerMsgRow"><div className="playerMsgBubble playerMsgBubble--text"><p className="playerText dlgText--hint">I'm trying…</p></div></div>
      </div>
      <div className="dlgRulesBtns">
        <span className="dlgBtn">Ещё раз</span>
        <span className="dlgBtn dlgBtn--pit"><span className="dlgBtnAva"><PitAvatar size={22} /></span>Пит, помоги</span>
      </div>
    </div>
  )
}

export default memo(DialogRulesCard)
