import { lazy, Suspense, useMemo } from 'react'

const RotatePhoneModule = lazy(() => import('../../player/modules/rotate-phone/RotatePhoneModule.jsx'))

// Игра «Репетиция заказа» под чатом финала: модуль игры «Встряхни память» без карточки (bare) с планом-списком (dialogDrill.drillPlan). Он готовит слух и звук, пока идёт чат; запуск — startRef.current()
// в тапе по карточке «Репетиция заказа» (жест: микрофон, звук, полный экран). onStatus — готовность и проблемы для карточки, onDone — игра закрылась (итог — drillStages.takeDrillResult).
export default function DialogDrillHost({ plan, startRef, onStatus, onDone, admin = false }) {
  const node = useMemo(() => ({ id: 'dlg-drill', type: 'rotate_phone', isHistory: false, typeData: { rotate_phone: { plan } } }), [plan])
  return <div className="dlgDrillHost"><Suspense fallback={null}><RotatePhoneModule node={node} bare forceDebug={admin} startRef={startRef} onStatus={onStatus} onDone={onDone} /></Suspense></div>
}
