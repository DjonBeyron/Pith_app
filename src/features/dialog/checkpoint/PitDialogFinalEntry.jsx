import { useEffect, useState } from 'react'
import PitDialogFinal from '../PitDialogFinal.jsx'
import { checkpointKey, checkpointStore } from './finalCheckpoint.js'
import { viewSession } from '../../../shared/api/viewSession.js'

const SESSION_WAIT_MS = 1500

// Вход в финал с чекпойнтом: ключ зависит от пользователя, поэтому сначала спрашиваем сессию (локальное чтение), потом монтируем финал уже с тем, с чего он начинается.
export default function PitDialogFinalEntry(props) {
  const { lessonId = null, moduleId = null, dialog } = props
  const visit = dialog?.visit ?? 1
  const [checkpoint, setCheckpoint] = useState(null)
  useEffect(() => {
    let live = true
    const late = new Promise(r => setTimeout(r, SESSION_WAIT_MS, null))
    Promise.race([viewSession().catch(() => null), late]).then(s => { if (live) setCheckpoint(c => c ?? checkpointStore(checkpointKey({ userId: s?.user?.id, lessonId, moduleId, visit }))) })
    return () => { live = false }
  }, [lessonId, moduleId, visit])
  return checkpoint ? <PitDialogFinal {...props} checkpoint={checkpoint} /> : null
}
