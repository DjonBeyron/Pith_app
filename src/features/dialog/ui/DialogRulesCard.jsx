import { memo } from 'react'
import PitAvatar from '../../../shared/ui/PitAvatar.jsx'

// «Картинка» правил в чате перед сценой (владелец: «Пит отправляет кусок визуальный в виде фотки — что есть подсказки, как обратиться к Питу»): схема экрана сценки —
// три огонька подсказок, аватар Пита в углу (тап — чат), кнопка «Пит, помоги», микрофон. Рисуется кодом из тех же классов, что и сам экран; не кнопка.
function DialogRulesCard() {
  return (
    <div className="dlgRules" aria-label="Схема экрана: три подсказки, аватар Пита, кнопка «Пит, помоги»" role="img">
      <div className="dlgRulesTop">
        <span className="dlgLights"><i className="dlgLight" /><i className="dlgLight" /><i className="dlgLight" /></span>
        <span className="dlgRulesNote dlgRulesNote--l">3 подсказки</span>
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
