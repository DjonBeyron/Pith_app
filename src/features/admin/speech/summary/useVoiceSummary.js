import { useCallback, useEffect, useMemo, useState } from 'react'
import { loadVoiceBundle, dropVoiceBundle } from './voiceSummaryLoad.js'
import { voiceSections } from './voiceSummary.js'
import { voiceSection } from './voiceSummaryRun.js'
import { onRacePlanVoice } from './racePlanVoice.js'

// Состояние сводки «Что не озвучено»: пакет данных (кэш сессии), разделы и действие «Озвучить недостающие».
// after — любое значение, по смене которого сводка перечитывается (вкладка админки); deps подставляются в тестах.
// → { sections (null — читаю), busy (id раздела, который озвучивается), step, errors: { id раздела: текст }, voice(section), reload() }
const listeners = new Set() // озвучили в одном месте — счётчик вкладки и сводка перечитываются вместе
export function voiceChanged() { dropVoiceBundle(); listeners.forEach(fn => fn()) }
/** Подписка «озвучка изменилась» → отписка */
export function voiceChangeSignal(fn) { listeners.add(fn); return () => listeners.delete(fn) }
onRacePlanVoice(() => listeners.forEach(fn => fn())) // таблица Пита пересчитала план — сводка и счётчик вкладки перечитываются (без похода в базу: пакет в кэше)

export default function useVoiceSummary(after = null, { load = loadVoiceBundle, run = voiceSection } = {}) {
  const [bundle, setBundle] = useState(null)
  const [rev, setRev] = useState(0)
  const [busy, setBusy] = useState(null)
  const [step, setStep] = useState('')
  const [errors, setErrors] = useState({})
  useEffect(() => voiceChangeSignal(() => setRev(n => n + 1)), [])
  useEffect(() => {
    let live = true
    Promise.resolve(load()).then(b => { if (live) setBundle(b) }).catch(() => { if (live) setBundle({ errors: { all: 'не прочиталось' } }) })
    return () => { live = false }
  }, [after, rev, load])
  const sections = useMemo(() => (bundle ? voiceSections(bundle) : null), [bundle])

  const voice = useCallback(async section => {
    setBusy(section.id); setErrors(e => ({ ...e, [section.id]: undefined }))
    const { failed } = await run(section, { onStep: setStep })
    const n = Object.keys(failed).length
    setErrors(e => ({ ...e, [section.id]: n ? `Не озвучилось ${failed._all ? '' : `${n}: `}${Object.values(failed)[0]}` : undefined }))
    setBusy(null); setStep('')
    voiceChanged()
  }, [run])

  return { sections, busy, step, errors, voice, reload: voiceChanged }
}
