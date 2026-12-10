// Короткие звуки синтезом. Касание пилюли в репетиции (pillTap) и звонок на стойке «Микафе» (DialogCounter): короткий «дзынь» синтезом — три затухающих тона. Играет в AudioContext игры через её цепочку громкости
// (dialogSound.js: контекст открывается в этом же тапе) — тогда звонок звучит на том же уровне, что голоса. Нет контекста игры — свой контекст, как раньше.
import { getGameCtx } from '../../../shared/lib/gameAudioCtx.js'
import { outputOf } from '../../../shared/lib/audioLoudness.js'

const TONES = [[1760, 0.22, 0.9], [2640, 0.12, 0.6], [3520, 0.05, 0.35]]
const TAP = [[1046, 0.16, 0.09], [1568, 0.08, 0.07]] // касание пилюли в репетиции: короткий «тик», пилюля активна

export const ringBell = o => tones(TONES, o)
export const pillTap = o => tones(TAP, o)
const GO = [[784, 0.14, 0.1], [1175, 0.16, 0.16, 0.08]] // «старт»: Пит договорил, микрофон включён — две ноты вверх
export const pillGo = o => tones(GO, o)

function tones(list, { gameCtx = getGameCtx, output = outputOf } = {}) {
  try {
    const g = gameCtx(), shared = g?.state === 'running' ? g : null // контекст игры ещё не запущен (первый тап по звонку: он только открывается) — звоним своим, сразу, не дожидаясь его
    const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext
    const ctx = shared ?? (AC ? new AC() : null)
    if (!ctx) return
    const out = shared ? (output(shared, { kind: 'финал' }) ?? shared.destination) : ctx.destination
    const k = shared && out !== shared.destination ? 0.5 : 1 // цепочка игры усиливает — тоны вдвое тише
    const t = ctx.currentTime
    for (const [freq, vol, len, wait = 0] of list) {
      const osc = ctx.createOscillator(), gain = ctx.createGain()
      osc.type = 'sine'; osc.frequency.value = freq
      gain.gain.setValueAtTime(vol * k, t + wait); gain.gain.exponentialRampToValueAtTime(0.0001, t + wait + len)
      osc.connect(gain).connect(out); osc.start(t + wait); osc.stop(t + wait + len)
    }
    if (!shared) setTimeout(() => ctx.close().catch(() => {}), 1200)
  } catch { /* звука нет — Мия всё равно выйдет */ }
}
