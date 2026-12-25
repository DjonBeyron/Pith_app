import { levelAt } from '../../../shared/lib/audioEnvelope.js'
import { peekGameCtx } from '../../../shared/lib/gameAudioCtx.js'

// Диагностика рта — одна строка на реплику в трассу сцены («рот: …», sceneTrace.js; у кружка финала она попадает в журнал чата строкой `circ`, circleLog.js),
// чтобы по журналу с iPhone был виден настоящий сдвиг рта и поведение часов звука. Собирается из того, что рот и так читает каждый такт (часы элемента, время стены,
// открыт ли рот) — стили и геометрия не читаются, DOM не трогается; память — два массива на MAX тактов (≈ минута речи). Что в строке:
//  · источник часов (<audio>.currentTime или буфер Web Audio) и чем опрашивается (кадр / таймер N мс);
//  · «шаг часов мин/ср/макс» — интервал между ИЗМЕНЕНИЯМИ currentTime: ≈ 16 мс — часы идут каждый кадр, 100–250 мс — ступеньками (рот досчитывает время сам, mouthClock.js);
//  · «первое изменение через N мс» и «за первые 500 мс набрали M мс» — стоят ли часы в начале реплики, пока звук уже идёт;
//  · «ход» — сколько секунд файла прошло за секунду стены (должно быть ≈ скорости воспроизведения);
//  · «досчёт ср/макс» — на сколько сглаженные часы были впереди сырых (возраст залежалого значения);
//  · «рот к огибающей: лаг N мс» — при каком сдвиге открытость рта лучше всего совпадает с громкостью файла: минус — рот раньше звука (так и задумано, ≈ упреждение),
//    плюс — позже; «совп.» — доля тактов, где рот и громкость согласны при этом сдвиге. Только когда рот шёл по огибающей;
//  · задержка вывода контекста игры (outputLatency / baseLatency), если звук шёл буфером.
const MAX = 4096
const LAG_MS = 200, LAG_STEP_MS = 5
const r0 = v => Math.round(v)

/** Лучший сдвиг рта относительно огибающей, мс (минус — рот раньше): t[i] — время файла такта (с), open[i] — рот открыт; gateAt — порог громкости «рот открыт» */
export function bestMouthLag(t, open, n, lv, gateAt) {
  if (!lv || n < 20) return null
  let best = -1, from = 0, to = 0
  for (let lag = -LAG_MS; lag <= LAG_MS; lag += LAG_STEP_MS) {
    let hit = 0
    for (let i = 0; i < n; i++) if ((levelAt(lv, t[i] - lag / 1000) >= gateAt) === !!open[i]) hit++
    if (hit > best) { best = hit; from = to = lag } else if (hit === best && lag === to + LAG_STEP_MS) to = lag
  }
  return { lag: r0((from + to) / 2), match: best / n }
}

export function createMouthDiag() {
  const t = new Float32Array(MAX), open = new Uint8Array(MAX)
  let n = 0, w0 = NaN, raw0 = 0, lastRaw = NaN, lastChange = 0, first = null, at500 = null, wEnd = 0, rawEnd = 0
  let ticks = 0, tMin = Infinity, tMax = 0, tSum = 0, aheadSum = 0, aheadMax = 0, reads = 0
  return {
    /** Один такт рта: wall — performance.now(), raw — часы элемента (с), est — сглаженные часы (с), isOpen — рот открыт */
    sample(wall, raw, est, isOpen) {
      if (Number.isNaN(w0)) { w0 = wall; raw0 = raw; lastRaw = raw; lastChange = wall }
      if (raw !== lastRaw) {
        const dw = wall - lastChange
        if (first == null) first = dw
        else { ticks++; tSum += dw; if (dw < tMin) tMin = dw; if (dw > tMax) tMax = dw }
        lastRaw = raw; lastChange = wall
      }
      if (at500 == null && wall - w0 >= 500) at500 = (raw - raw0) * 1000
      wEnd = wall; rawEnd = raw; reads++
      const a = (est - raw) * 1000
      aheadSum += a; if (a > aheadMax) aheadMax = a
      if (n < MAX) { t[n] = est; open[n] = isOpen ? 1 : 0; n++ }
    },
    /** Строка итога реплики; тактов мало — null. lv — огибающая, по которой шёл рот (или null), gateAt — её порог «рот открыт», leadSec — упреждение, pollMs — шаг таймера (0 — кадр) */
    report({ audio = null, lv = null, gateAt = 0.12, leadSec = 0, pollMs = 0 } = {}) {
      if (reads < 10) return null
      const buffer = !!audio?.isBufferAudio
      const parts = [`часы ${buffer ? 'буфера Web Audio' : '<audio>.currentTime'}, опрос ${pollMs > 0 ? `таймер ${pollMs} мс` : 'каждый кадр'}`]
      parts.push(ticks ? `шаг часов мин/ср/макс ${r0(tMin)}/${r0(tSum / ticks)}/${r0(tMax)} мс (${ticks} изм. за ${reads} тактов)` : 'часы не менялись')
      if (first != null) parts.push(`первое изменение через ${r0(first)} мс${at500 != null ? `, за первые 500 мс набрали ${r0(at500)} мс` : ''}`)
      if (wEnd - w0 > 300) parts.push(`ход ${Math.round((rawEnd - raw0) * 1000 / (wEnd - w0) * 1000) / 1000}×`)
      parts.push(`досчёт ср/макс ${r0(aheadSum / reads)}/${r0(aheadMax)} мс`, `упреждение ${r0(leadSec * 1000)} мс`)
      const lag = bestMouthLag(t, open, n, lv, gateAt)
      parts.push(lag ? `рот к огибающей: лаг ${lag.lag} мс (совп. ${Math.round(lag.match * 100)} %)` : 'рот не по огибающей (тайминги слов)')
      if (buffer) { const c = peekGameCtx(); if (c) parts.push(`вывод: outputLatency ${Number.isFinite(c.outputLatency) ? r0(c.outputLatency * 1000) : '—'} мс, baseLatency ${Number.isFinite(c.baseLatency) ? r0(c.baseLatency * 1000) : '—'} мс`) }
      return `рот: ${parts.join('; ')}`
    },
  }
}
