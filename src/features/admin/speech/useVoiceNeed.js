import { useEffect, useState } from 'react'
import { loadVoiceBundle } from './summary/voiceSummaryLoad.js'
import { voiceSections, voiceTotal } from './summary/voiceSummary.js'
import { voiceChangeSignal } from './summary/useVoiceSummary.js'
import { CAT_LINES } from '../../player/modules/rotate-phone/wordLaneCatLines.js'
import { auditVoice, raceCatalog } from './voiceAudit.js'
import { needEntries } from '../../timeline/check/scenarioNeed.js'

// Красный счётчик на вкладке «Голос»: сколько записей в приложении без голоса или с устаревшим голосом. Это СУММА сводки «Что не озвучено»
// (summary/voiceSummary.js — один источник правды: число на вкладке и в первом блоке вкладки всегда одно и то же). Раньше (v3.3.361) счётчик
// считал только реплики «Встряхнём память»; теперь — все разделы: знакомство, слова первой игры, реплики Пита и Мии, слова уроков, посты, финалы.
// Перечитывается при смене вкладки админки (after) и после любой озвучки из сводки; пакет данных держится в кэше сессии (voiceSummaryLoad.js).
// Не прочиталось — null: счётчика нет.
/** Только реплики «Встряхнём память», которые звучат в сегодняшней игре (то же число показывает «Проверка сценария» на таймлайне): raw — сырые настройки реплик */
export function voiceNeedOf(raw) {
  const a = auditVoice(raw, raceCatalog(), CAT_LINES), need = needEntries(a.byId), n = st => need.filter(e => st.includes(e.status)).length
  return { total: need.length, stale: n(['stale']), fresh: n(['new']), none: n(['none', 'nodur']), spare: a.missing.length - need.length, text: need.slice(0, 8).map(e => `${e.id}: ${e.reason}`).join('\n') }
}

/** Вся сводка: bundle — пакет voiceSummaryLoad.loadVoiceBundle */
export function voiceNeedAll(bundle) {
  const sections = voiceSections(bundle), t = voiceTotal(sections)
  return { total: t.need, stale: t.stale, text: `Не озвучено: ${sections.filter(s => s.need).map(s => `${s.group} → ${s.title}: ${s.need}`).join('; ')}` }
}

export default function useVoiceNeed(after, load = loadVoiceBundle) {
  const [need, setNeed] = useState(null)
  const [rev, setRev] = useState(0)
  useEffect(() => voiceChangeSignal(() => setRev(n => n + 1)), [])
  useEffect(() => {
    let live = true
    Promise.resolve(load()).then(r => { if (live) setNeed(r ? voiceNeedAll(r) : null) }).catch(() => { if (live) setNeed(null) })
    return () => { live = false }
  }, [after, rev]) // eslint-disable-line react-hooks/exhaustive-deps -- load постоянный, перечитываем по смене after
  return need
}
