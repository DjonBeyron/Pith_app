import { lazy, Suspense } from 'react'

// Ленивая обёртка над PitDialogFinal: сцена, микрофон и Vosk-проводка не попадают в основной бандл (нужны только тем, кто дошёл до финала-диалога).
// Те же пропсы, что у PitDialogFinal. fallback — тёмный экран цвета диалога (без белой вспышки).
const PitDialogFinal = lazy(() => import('./PitDialogFinal.jsx'))
const DARK = <div className="dlgFinal" aria-busy="true" />

export default function PitDialogFinalLazy(props) {
  return (
    <Suspense fallback={DARK}>
      <PitDialogFinal {...props} />
    </Suspense>
  )
}
