// Сигналы микрофона в кафе финала (просьба владельца 2026-12-13): «включился» — короткий восходящий, «выключился» — нисходящий. Синтез на общем AudioContext игры
// (getGameCtx, как bellSound.js) — своего контекста нет: контекст игры не запущен — сигнала просто нет. Микрофон сцены без эхоподавления, поэтому сигнал очень короткий (80 мс)
// и тихий (пик 0,04 до цепочки громкости): он должен остаться ниже речи, а текст Vosk из него не получится (нет слов — авто-стоп без текста не срабатывает).
// Выключатель: localStorage pithy_dlg_cue_v1 = '0' — без сигналов (интерфейса пока нет).
import { getGameCtx } from '../../../shared/lib/gameAudioCtx.js'
import { outputOf } from '../../../shared/lib/audioLoudness.js'

export const CUE_KEY = 'pithy_dlg_cue_v1'
export const CUE_MS = 80
export const CUE_VOL = 0.04
export const CUES = { on: [620, 930], off: [820, 520] } // [частота в начале, в конце], Гц

const enabled = () => { try { return globalThis.localStorage?.getItem(CUE_KEY) !== '0' } catch { return true } }

/** kind: 'on' | 'off'. true — сигнал поставлен в очередь вывода */
export function micCue(kind, { gameCtx = getGameCtx, output = outputOf, isOn = enabled } = {}) {
  try {
    const [from, to] = CUES[kind] ?? []
    const ctx = gameCtx()
    if (!from || !isOn() || ctx?.state !== 'running') return false
    const out = output(ctx, { kind: 'финал' }) ?? ctx.destination
    const k = out !== ctx.destination ? 0.5 : 1 // цепочка игры усиливает — вдвое тише (как в bellSound.js)
    const t = ctx.currentTime + 0.01, len = CUE_MS / 1000
    const osc = ctx.createOscillator(), gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(from, t); osc.frequency.exponentialRampToValueAtTime(to, t + len)
    gain.gain.setValueAtTime(0.0001, t); gain.gain.linearRampToValueAtTime(CUE_VOL * k, t + 0.012); gain.gain.exponentialRampToValueAtTime(0.0001, t + len)
    osc.connect(gain).connect(out); osc.start(t); osc.stop(t + len + 0.01)
    return true
  } catch { return false }
}
