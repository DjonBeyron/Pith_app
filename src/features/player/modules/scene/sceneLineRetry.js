import { getSceneAudioElement } from '../../../scene/v2/sceneAudioUnlock.js'
import { lineDurationMs } from './sceneProgressPlan.js'
import { ms } from '../../../scene/v2/sceneTrace.js'

// Сорванная реплика (необязательная защита, SceneModule retryShortLine — кружок финала-диалога): у реплики есть файл, а она «доиграла» быстрее
// SHORT_LINE_SHARE своей плановой длины — файл не прозвучал (журнал iPhone v3.3.580: элемент после прогрева отдал ended за 29 мс при duration = 0,
// кружок начался со второй реплики). Такая реплика запускается заново один раз за проход, с чистой загрузкой файла (useScenePlayback).
export const SHORT_LINE_SHARE = 0.25

export function isTornLine({ elapsedMs, plannedMs, hasFile, retried = false }) {
  return !!hasFile && !retried && plannedMs > 0 && Number.isFinite(elapsedMs) && elapsedMs < plannedMs * SHORT_LINE_SHARE
}

/**
 * Шаг защиты в useScenePlayback: prev → raw — смена состояния режиссёра, L — { index, run, at, retried:Set } текущей реплики (меняется здесь).
 * → true: реплика сорвана и запущена заново с чистой загрузкой (вызывающий состояние наружу не отдаёт).
 */
export function retryTornLine({ prev, raw, L, scene, rate, trace, api, getEl = getSceneAudioElement }) {
  const left = prev.status === 'playing' && L.run === prev.run && (raw.status === 'ended' || (raw.status === 'playing' && raw.run !== L.run && raw.index === L.index + 1))
  const line = left ? scene?.timeline?.[L.index] : null
  const plannedMs = line ? lineDurationMs(scene, line, { rate }) : 0
  if (left && isTornLine({ elapsedMs: raw.at - L.at, plannedMs, hasFile: !!line?.audioUrl, retried: L.retried.has(L.index) })) {
    L.retried.add(L.index)
    trace(`реплика ${L.index + 1} СОРВАНА: кончилась за ${ms(raw.at - L.at)} при плане ${plannedMs} мс — файл не прозвучал → запускаем заново с чистой загрузкой`)
    const a = getEl()
    try { a?.pause(); a?.removeAttribute('src'); a?.load() } catch { /* элемент недоступен — реплика назначит src сама */ }
    if (raw.status === 'ended') api()?.play(L.index); else api()?.goTo(L.index)
    return true
  }
  if (raw.status === 'playing' && raw.run !== L.run) { L.index = raw.index; L.run = raw.run; L.at = raw.at }
  if (raw.status === 'ended' || raw.status === 'idle') L.retried.clear()
  return false
}
