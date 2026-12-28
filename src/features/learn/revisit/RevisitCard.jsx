import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Coffee } from 'lucide-react'
import PitDialogFinal from '../../dialog/PitDialogFinalLazy.jsx'
import { unlockSafely } from '../../lessons/launchUnlock.js'
import { confirmMicForDialog } from '../../../shared/lib/micAccess.js'
import { useRevisit } from './useRevisit.js'
import { npcNames, placeTitle } from '../../dialog/data/dialogNames.js'
import '../../../styles/learn-race.css'

// Карточка «Мия зовёт в кафе» в «Моей памяти» (решение владельца 2026-12-03): повторный визит в сцену финала модуля — через два дня с новым содержанием, через неделю с первым сценарием
// (dialog/revisit/dialogRevisit.js). Необязательная: нет открытого визита — карточки нет; не зашёл — визит через несколько дней пропадёт сам.
// Тап — жест: в нём открывается звук сцен и спрашивается доступ к микрофону, если его ещё ни разу не давали (как в «Начать урок» у финала), потом сцена поверх вкладки. Закрыли или прошли — карточка перечитывается.
export default function RevisitCard({ on = true, onChanged = null }) {
  const { visit, reload } = useRevisit(on)
  const [open, setOpen] = useState(false)
  if (!visit) return null
  const start = () => { unlockSafely([{ type: 'scene' }]); Promise.resolve(confirmMicForDialog()).catch(() => null).finally(() => setOpen(true)) }
  const close = () => { setOpen(false); reload(); onChanged?.() }
  return (
    <>
      <div className="rcVisit" data-testid="revisit-card" data-visit={visit.visit}>
        <Coffee size={20} aria-hidden="true" />
        <div className="rcVisitText">
          <p className="rcVisitTitle">{npcNames(visit.dialog).name} зовёт в «{placeTitle(visit.dialog)}»</p>
          <p className="rcVisitSub">{visit.visit === 2 ? visit.dialog.scene?.brief?.ru || 'Ситуация новая, фраза та же' : 'Прошла неделя, проверим, что фраза на месте'}</p>
        </div>
        <button type="button" className="lrBtn lrBtnMain" onClick={start} data-testid="revisit-go">Зайти</button>
      </div>
      {open && createPortal(
        <div className="dlgOverlay"><PitDialogFinal dialog={visit.dialog} lessonId={null} moduleId={visit.moduleId} onClose={close} onSummaryClose={close} /></div>,
        document.body,
      )}
    </>
  )
}
