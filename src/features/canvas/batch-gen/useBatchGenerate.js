import { useState, useCallback, useRef } from 'react'
import { buildBatchPlan, scopeOf } from './batchGenPlan.js'
import { generateSpeech } from '../../../shared/lib/ttsApi.js'
import { generateImage } from '../../../shared/lib/imageGenApi.js'
import { buildAutoTimeline } from '../table-editor/autoTimeline.js'
import { makeReleaser } from './fileRelease.js'
import { analyzeWaveform, probeAudioDuration } from '../../../shared/lib/audioUtils.js'

const DEFAULT_CROP = { x: 0, y: 0, scale: 1 }

// Пакетная генерация озвучки/фото по всем нодам урока разом («⚡» в шапке
// холста, BatchGeneratePanel.jsx) — заполняет только то, чего ещё нет
// (готовые ноды buildBatchPlan пропускает молча, не как «ошибка»).
// Строго последовательно, не параллельно: бесплатные квоты ElevenLabs/
// Cloudflare не любят всплеск параллельных запросов, и только так честно
// считается ETA — по среднему времени уже обработанных элементов.
// scope — строки списка сломанных нод («⚡ Озвучить и сгенерировать заново»): план только по ним, см. batchGenPlan.js
// removeFile — onRemoveLessonFile канваса: у «Переозвучить всё» старый файл помечается к удалению и стирается из R2 при «Сохранить» (useLessonFiles.syncToServer) — до сохранения ученик играет по старому url
export function useBatchGenerate(boardApiRef, pickFile, scope = null, removeFile = null) {
  const [plan, setPlan] = useState(null) // null — ещё не строили план
  const [redoPlan, setRedoPlan] = useState(null) // «переозвучить всё»: все озвучиваемые ноды, и озвученные тоже
  const [mode, setMode] = useState('fill') // 'fill' | 'redo' — какой план идёт в работу
  const [running, setRunning] = useState(false)
  const [results, setResults] = useState([]) // { seq, kind, status: 'done'|'error', message? }
  const [etaMs, setEtaMs] = useState(null)
  const cancelRef = useRef(false)

  const refreshPlan = useCallback(() => {
    const nodes = boardApiRef.current?.getNodes() ?? []
    setPlan(buildBatchPlan(nodes, scopeOf(scope)))
    setRedoPlan(scope ? null : buildBatchPlan(nodes, null, { redo: true }))
    setMode('fill')
    setResults([])
    setEtaMs(null)
  }, [boardApiRef, scope])

  const cancel = useCallback(() => { cancelRef.current = true }, [])

  const start = useCallback(async (redo = false) => {
    const run = redo ? redoPlan : plan
    if (!run || running) return
    if (redo) setMode('redo')
    const nodes0 = boardApiRef.current?.getNodes() ?? []
    const release = makeReleaser(nodes0, run.items)
    cancelRef.current = false
    setRunning(true)

    async function runAudio(item) {
      const { file, wordTimings } = await generateSpeech(item.text)
      const fileId = pickFile(file)
      const blobUrl = URL.createObjectURL(file)
      let waveformData = null, duration = null
      try {
        ;[waveformData, duration] = await Promise.all([analyzeWaveform(blobUrl), probeAudioDuration(blobUrl)])
      } finally {
        URL.revokeObjectURL(blobUrl)
      }
      boardApiRef.current.patchNodeTypeData(item.nodeId, data => (
        item.isTable
          // Авто-таблица: сразу монтируем ячейки под голос и отправляем таблицу в чат
          ? { ...data, file_id: fileId, waveformData, wordTimings, duration, sendToChat: true, ...buildAutoTimeline({ cells: data.table?.cells, wordTimings, duration }) }
          : { ...data, file_id: fileId, waveformData, wordTimings, duration }
      ))
      // Новый файл уже в ноде — прежний помечаем к удалению (сотрётся при сохранении урока); сбой не роняет озвучку
      try { const old = release(item, fileId); if (old) removeFile?.(old) } catch (e) { console.warn('[BatchGenerate] release old file failed', e) }
    }

    async function runPhoto(item) {
      const file = await generateImage(item.text)
      const fileId = pickFile(file)
      if (item.photoId) {
        // Вариант ноды photo_choice — свой fileId внутри массива photos,
        // не typeData.file_id напрямую (см. NodePhotoChoicePicker.jsx)
        boardApiRef.current.patchNodeTypeData(item.nodeId, data => ({
          ...data,
          photos: (data.photos ?? []).map(p => (p.id === item.photoId ? { ...p, fileId, photoUrl: null } : p)),
        }))
      } else {
        boardApiRef.current.patchNodeTypeData(item.nodeId, (data, node) => ({
          ...data,
          file_id: fileId,
          crop: DEFAULT_CROP,
          ...(node.type === 'sticker' ? { isVideo: false } : {}),
        }))
      }
    }

    const durations = []
    for (let i = 0; i < run.items.length; i++) {
      if (cancelRef.current) break
      const item = run.items[i]
      const t0 = Date.now()
      try {
        if (item.kind === 'audio') await runAudio(item)
        else await runPhoto(item)
        setResults(r => [...r, { seq: item.seq, kind: item.kind, status: 'done' }])
      } catch (e) {
        console.error('[BatchGenerate] failed', item, e)
        setResults(r => [...r, { seq: item.seq, kind: item.kind, status: 'error', message: e?.message ?? 'ошибка' }])
      }
      durations.push(Date.now() - t0)
      const avg = durations.reduce((a, b) => a + b, 0) / durations.length
      const remaining = run.items.length - (i + 1)
      setEtaMs(remaining > 0 ? Math.round(avg * remaining) : 0)
    }
    setRunning(false)
  }, [plan, redoPlan, running, pickFile, removeFile, boardApiRef])

  return { plan: mode === 'redo' ? redoPlan : plan, redoPlan, refreshPlan, running, results, etaMs, start, cancel }
}
