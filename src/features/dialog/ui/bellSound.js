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
const WIN = [[1046, 0.34, 0.14], [1318, 0.34, 0.14, 0.08], [1568, 0.4, 0.3, 0.16], [2093, 0.16, 0.34, 0.16]] // «засчитано»: три ноты вверх. Синтез на контексте игры, а не файл интерфейса: в аудиорежиме игры (микрофон открыт) <audio> на iPhone звучал через раз (владелец 2026-12-17). Громче в 2,5 раза и с верхней нотой: тихие тоны терялись под голосом Пита — «нет звука успеха» (владелец 2026-12-19)
export const pillWin = o => tones(WIN, o)

// Пицца упала на стойку (владелец 2026-12-20: «озвучь падение пиццы»): глухой удар — тон, съезжающий вниз (у динамика телефона низов нет, поэтому старт с 340 Гц), плюс шлепок шумом; второй, тихий — отскок
const THUD = [[340, 90, 0.5, 0.2, 0], [170, 60, 0.42, 0.26, 0], [300, 110, 0.2, 0.12, 0.34]] // [частота от, до, громкость, длина, задержка]
export const pizzaThud = o => play((ctx, out, k, t) => {
  for (const [f0, f1, vol, len, wait] of THUD) {
    const osc = ctx.createOscillator(), gain = ctx.createGain()
    osc.type = 'triangle'; osc.frequency.setValueAtTime(f0, t + wait); osc.frequency.exponentialRampToValueAtTime(f1, t + wait + len * 0.7)
    gain.gain.setValueAtTime(0.0001, t + wait); gain.gain.linearRampToValueAtTime(vol * k, t + wait + 0.004); gain.gain.exponentialRampToValueAtTime(0.0001, t + wait + len)
    osc.connect(gain).connect(out); osc.start(t + wait); osc.stop(t + wait + len)
  }
  const n = Math.floor(ctx.sampleRate * 0.07), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0)
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2
  const src = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain()
  src.buffer = buf; lp.type = 'lowpass'; lp.frequency.value = 1400; g.gain.value = 0.5 * k
  src.connect(lp).connect(g).connect(out); src.start(t)
}, o)

const tones = (list, o) => play((ctx, out, k, t) => {
  for (const [freq, vol, len, wait = 0] of list) {
    const osc = ctx.createOscillator(), gain = ctx.createGain()
    osc.type = 'sine'; osc.frequency.value = freq
    gain.gain.setValueAtTime(0.0001, t + wait); gain.gain.linearRampToValueAtTime(vol * k, t + wait + 0.006); gain.gain.exponentialRampToValueAtTime(0.0001, t + wait + len) // атака 6 мс: без щелчка на старте
    osc.connect(gain).connect(out); osc.start(t + wait); osc.stop(t + wait + len)
  }
}, o)

function play(draw, { gameCtx = getGameCtx, output = outputOf } = {}) {
  try {
    const g = gameCtx(), shared = g?.state === 'running' ? g : null // контекст игры ещё не запущен (первый тап по звонку: он только открывается) — звоним своим, сразу, не дожидаясь его
    const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext
    const ctx = shared ?? (AC ? new AC() : null)
    if (!ctx) return
    const out = shared ? (output(shared, { kind: 'финал' }) ?? shared.destination) : ctx.destination
    const k = shared && out !== shared.destination ? 0.5 : 1 // цепочка игры усиливает — тоны вдвое тише
    const t = ctx.currentTime + (shared ? 0.01 : 0.06) // свой контекст только что создан: первые десятки мс вывода ещё не слышны — «звонок оборван в начале» (владелец 2026-12-10)
    try { if (ctx.state !== 'running') ctx.resume?.() } catch { /* уже идёт */ }
    draw(ctx, out, k, t)
    if (!shared) setTimeout(() => ctx.close().catch(() => {}), 1500)
  } catch { /* звука нет — Мия всё равно выйдет */ }
}
