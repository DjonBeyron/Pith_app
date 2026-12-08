import { useCallback, useEffect, useMemo, useState } from 'react'
import { listWordAudio, cachedWordAudio, subscribeWordAudio } from '../../../shared/lib/wordAudio/wordAudioApi.js'
import { generateWordAudio } from '../../../shared/lib/wordAudio/wordAudioGenerate.js'
import { getCatLines } from '../../../shared/api/catLinesApi.js'
import { normalizeLines } from '../../player/modules/rotate-phone/wordLaneCatLines.js'
import { lineVoiced } from '../../rehearsal/rehearsalLines.js'
import { voicePitLines } from '../../rehearsal/rehearsalVoice.js'
import { saveLineText } from '../../admin/speech/raceLineText.js'
import { normalizePlan } from '../../rehearsal/rehearsalPlan.js'
import { DRILL_LINES } from '../../pitrace/drill/raceDrillLines.js'
import { drillOf, drillPlan, drillVoiceRows } from './dialogDrill.js'

// Вся озвучка «Репетиции заказа» одним списком (владелец 2026-12-08: «приведи озвучку к единому стилю, просто разделяя по блокам»): что Пит говорит в разминке, разложено по блокам —
// слова, вводные и ситуации, фразы целиком (библиотека слов word_audio, generateWordAudio) и реплики Пита: объявления этапов и короткие реплики по ходу (настройки реплик, voicePitLines).
// Запись блока: { id, block, text, note?, url (своя озвучка или null), alt (у неозвученной копии — запись игры), line, key }. run(список) озвучивает по одной и ведёт ход (busy);
// всё пишется на сервер сразу — кнопка «💾» редактора финала для этого не нужна. Зависимости подставляются в тестах (deps.lines — готовые настройки реплик).
export const DRILL_BLOCKS = [['en', 'Слова по-английски'], ['ru', 'Вводные и ситуации (по-русски)'], ['whole', 'Фразы целиком'], ['stage', 'Объявления этапов и итог'], ['live', 'Реплики по ходу']]

export default function useDrillVoice(dialog, deps = {}) {
  const d = { loadLines: () => getCatLines({ fresh: true }), voiceLines: voicePitLines, saveText: saveLineText, generate: generateWordAudio, ...deps }
  const on = !!drillOf(dialog)
  const [lib, setLib] = useState(() => cachedWordAudio())
  const [lines, setLines] = useState(() => (deps.lines ? normalizeLines(deps.lines) : null))
  const [busy, setBusy] = useState(null) // { id, text, done, total }
  const [errs, setErrs] = useState([])
  const [note, setNote] = useState('')
  const { loadLines } = d
  const reload = useCallback(() => Promise.resolve(loadLines()).then(r => setLines(normalizeLines(r))).catch(() => setLines(l => l ?? normalizeLines(null))), [loadLines])
  useEffect(() => { if (!on) return undefined; listWordAudio().then(setLib).catch(() => {}); reload(); return subscribeWordAudio(setLib) }, [on]) // eslint-disable-line react-hooks/exhaustive-deps -- один раз на диалог с репетицией
  const blocks = useMemo(() => {
    if (!on) return []
    const words = drillVoiceRows(normalizePlan(drillPlan(dialog))).map(r => ({ id: r.key, key: r.key, block: r.kind, text: r.text, url: lib?.get(r.key)?.url ?? null }))
    const own = lines ? DRILL_LINES.map(l => ({ id: l.id, line: true, block: l.copy ? 'live' : 'stage', text: lines[l.id].text, note: l.when, url: lineVoiced(l.id, lines[l.id]) ? lines[l.id].url : null, alt: l.copy ? lines[l.instead[0]]?.url ?? null : null })) : []
    return DRILL_BLOCKS.map(([id, title]) => ({ id, title, items: [...words, ...own].filter(i => i.block === id) })).filter(b => b.items.length)
  }, [on, dialog, lib, lines])
  const items = useMemo(() => blocks.flatMap(b => b.items), [blocks])
  const missing = useMemo(() => items.filter(i => !i.url), [items])

  /** Озвучить записи по одной (озвученные — заново); ошибка одной не мешает остальным */
  async function run(list) {
    if (!list.length || busy) return
    const failed = []
    let n = 0
    setErrs([]); setNote('')
    for (const it of list) {
      setBusy({ id: it.id, text: it.text, done: n++, total: list.length })
      try {
        if (it.line) { const r = await d.voiceLines({ ids: [it.id] }); if (r?.failed?.[it.id]) throw new Error(r.failed[it.id]); await reload() } else await d.generate(it.key, it.text)
      } catch (e) { failed.push(`«${it.text}»: ${e?.message ?? e}`) }
    }
    setBusy(null); setErrs(failed)
    setNote(`Озвучено ${list.length - failed.length} из ${list.length}. Записано на сервер сразу — «💾» нажимать не нужно.`)
  }
  /** Поправить текст реплики Пита (после правки её нужно переозвучить) */
  async function saveText(id, text) {
    setErrs([])
    try { setLines(await d.saveText(id, text)); setNote('Текст сохранён. Переозвучьте реплику, чтобы запись говорила новый текст.') } catch (e) { setErrs([e?.message ?? String(e)]) }
  }
  return { on, blocks, items, missing, busy, errs, note, run, saveText }
}
