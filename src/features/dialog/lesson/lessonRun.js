// Ход репетиции с Питом: идёт по долям сценария (lessonScript.lessonBeats) и ведёт состояние экрана. Не React: экран даёт show(состояние), голос (lessonVoice), слух (lessonHear) и паузу sleep.
// Состояние: { top: { text, ru, tokens, shown, hidden } | null — фраза кафе сверху (печатается в такт голосу), sub — реплика Пита текстом (только если у неё нет озвучки),
//   pills: [{ en, ru, fill 0…1, s: '' | 'demo' | 'demo done' | 'lit' (выбрана: белая, «заряжается», Пит говорит) | 'lit ear' (микрофон включён: говори) | 'done' }],
//   old — прошлые пилюли, пока уезжают вверх, oldTop — фраза сверху, уезжающая вместе с ними, topBelt — ход ленты, с которого стоит нынешняя фраза сверху (по нему экран запускает её приезд); belt — номер хода ленты (растёт на каждый: прошлые уезжают, новые приезжают — одним движением), lane: 'none' | 'in' | 'hold' | 'out', phase: 'talk' | 'you', picked, tapOnly (слуха нет: касание = ответ), fork (развилка после первого прохода: пилюли-выбор «ещё раз / в кафе», только касанием), quick, at / of — номер шага, dots: [0 | 1 | 2] — точки шагов (половина — первый проход, целая — второй) }.
// Ход ученика в первом проходе: касание пилюли → Пит: «попробуй сказать» + фраза → слух включается сразу (HEAR_MS — только хвост его голоса), а пилюля «оживает» и звучит сигнал чуть позже (EAR_MS):
// кто начал говорить раньше сигнала, того уже слышат (владелец 2026-12-10) → слова заливают пилюлю → засчитано → через DONE_MS пилюли уезжают (не висят над следующей репликой).
// Во втором проходе Пит говорит только вопрос кафе; касание пилюли — он МОЛЧИТ, микрофон включён сразу; касание уха на пилюле (tap(i, true)) — сначала Пит произносит фразу, потом слух.
// Говорит, не выбрав, — Пит просит сначала выбрать. Микрофон не запирает: не расслышали LISTEN_MS — Пит говорит фразу сам, ещё раз — ответ принят. tap(i, listen) → true/false (принято или нет: после принятого касания ещё TAP_GAP_MS остальные игнорируются) / skip() зовёт экран. Итог start(): { done, picks, cafe? } (cafe — на развилке выбрано «в кафе»).
import { tokensOf, tokenStarts, shownAt } from '../ui/dialogTyping.js'

export const LISTEN_MS = 8000, IN_MS = 900, OUT_MS = 700, DONE_MS = 900, STRAY_GAP_MS = 7000, TAP_GAP_MS = 700, HEAR_MS = 110, EAR_MS = 230
const STOP = Symbol('stop')

export function createLessonRun({ beats, noTap = '', tries = [], show, voice, hear, sleep = ms => new Promise(r => setTimeout(r, ms)), now = () => Date.now(), setTimer = setTimeout, clearTimer = clearTimeout }) {
  const steps = [...new Set(beats.filter(b => b.t === 'you').map(b => b.step))]
  let st = { top: null, sub: '', pills: [], old: [], oldTop: null, topBelt: 0, belt: 0, lane: 'none', phase: 'talk', picked: -1, tapOnly: false, fork: false, quick: false, at: 0, of: steps.length, dots: steps.map(() => 0) }
  let dead = false, turn = null, strayAt = -Infinity, tapAt = -Infinity, listenTimer = 0, tryN = 0
  const picks = {}
  const set = patch => { st = { ...st, ...patch }; if (!dead) show(st) }
  const pill = (i, patch) => set({ pills: st.pills.map((p, k) => (k === i ? { ...p, ...patch } : p)) })
  const live = async p => { const r = await p; if (dead) throw STOP; return r }
  const say = async (text, o) => { if (!text) return true; set({ sub: subOf(text) }); hear.mute(true); return live(voice.say(text, o)) }
  const subOf = text => (voice.hitOf(text) ? '' : text) // субтитры над Питом скрыты (владелец 2026-12-09); текст — только когда реплика не озвучена, иначе урок шёл бы молча
  const starts = (text, hit) => { const tokens = tokensOf(text); return { tokens, at: tokenStarts(tokens, hit?.words, hit?.duration) } }
  // фраза сверху печатается в такт голосу (нет таймингов — равномерно по длительности)
  async function typed(b) {
    const { tokens, at } = starts(b.text, voice.hitOf(b.text))
    set({ top: { text: b.text, ru: b.silent ? b.ru ?? '' : '', tokens, shown: b.silent ? tokens.length : 0, hidden: !!b.hidden } })
    if (b.silent) return
    const est = (ms, total) => Math.ceil((ms / Math.max(1, total)) * tokens.length)
    await say(b.text, { rate: b.rate ?? 1, onTime: (ms, total) => { const n = b.hidden ? 0 : at ? shownAt(at, ms) : est(ms, total); if (n !== st.top?.shown) set({ top: { ...st.top, shown: n } }) } })
    set({ top: { ...st.top, shown: b.hidden ? 0 : tokens.length } })
  }
  async function demo(b) {
    const { tokens, at } = starts(b.text, voice.hitOf(b.text))
    pill(b.index, { s: 'demo', fill: 0 })
    await say(b.text, { onTime: (ms, total) => { const f = (at ? shownAt(at, ms) : Math.ceil((ms / Math.max(1, total)) * tokens.length)) / tokens.length; if (f !== st.pills[b.index]?.fill) pill(b.index, { fill: f }) } })
    pill(b.index, { fill: 1, s: 'demo done' })
    await say(b.mean)
  }
  const clearListen = () => { clearTimer(listenTimer); listenTimer = 0 }
  function finish(i) {
    if (!turn) return
    const t = turn
    turn = null; clearListen(); hear.mute(true); voice.stop()
    set({ phase: 'talk', picked: i, pills: st.pills.map((p, k) => ({ ...p, s: k === i ? 'done' : '', fill: k === i ? 1 : 0 })) })
    t.done(i)
  }
  // выбрана пилюля: она белая и «заряжается», пока Пит говорит «попробуй сказать» + фразу; потом включается слух (или сразу ответ, если слуха нет).
  // Второй проход без уха (listen) — Пит молчит: пилюля сразу «говори»
  async function choose(i, again = 0, listen = false) {
    const t = turn
    if (!t) return
    const token = ++t.token
    const mine = () => !dead && turn === t && t.token === token
    const off = () => st.tapOnly || hear.isOff()
    clearListen()
    hear.mute(true)
    if (st.fork) { set({ picked: i }); finish(i); return } // развилка: касание и есть ответ
    const silent = st.quick && !listen && !again
    if (silent && off()) { set({ picked: i }); finish(i); return }
    set({ picked: i, sub: '', pills: st.pills.map((p, k) => ({ ...p, s: k === i ? (silent ? 'lit ear' : 'lit') : '', fill: 0 })) })
    if (!silent) {
      const lead = !st.quick && !again && tries.length ? tries[tryN++ % tries.length] : ''
      if (lead) { set({ sub: subOf(lead) }); await voice.say(lead); if (!mine()) return }
      set({ sub: '' })
      await voice.say(st.pills[i].en)
      if (!mine()) return
      await sleep(HEAR_MS) // хвост голоса Пита из динамика не должен попасть в слух
      if (!mine()) return
      if (off()) { finish(i); return }
    }
    hear.arm(st.pills, i); hear.mute(false) // слух уже принимает — раньше сигнала «говори»
    if (!silent) { await sleep(EAR_MS); if (!mine()) return; set({ pills: st.pills.map((p, k) => (k === i ? { ...p, s: 'lit ear' } : p)) }) }
    listenTimer = setTimer(() => { if (!mine()) return; if (again) finish(i); else choose(i, 1) }, LISTEN_MS)
  }
  async function stray() {
    const t = turn
    if (!t || st.picked >= 0 || voice.speaking() || now() - strayAt < STRAY_GAP_MS || !noTap) return
    strayAt = now()
    const token = ++t.token
    set({ sub: subOf(noTap) }); hear.mute(true)
    await voice.say(noTap)
    if (!dead && turn === t && t.token === token) { set({ sub: '' }); hear.mute(false) }
  }
  function you() {
    return new Promise(done => {
      turn = { done, token: 0 }
      set({ phase: 'you', picked: -1, sub: '', pills: st.pills.map(p => ({ ...p, s: '', fill: 0 })) })
      if (!st.fork && !hear.isOff()) { hear.arm(st.pills, -1); hear.mute(false) }
    })
  }
  const dot = (step, v) => { const k = steps.indexOf(step); set({ dots: st.dots.map((d, n) => (v === 2 ? (n <= k ? 2 : d) : n === k ? Math.max(d, v) : d)) }) }
  // Ход ленты: прошлые пилюли уезжают вверх, новые (если есть) приезжают снизу — одновременно
  async function belt(pills, patch = {}) {
    const topMoves = 'top' in patch && patch.top !== st.top // фраза сверху меняется ходом ленты: прошлая уезжает вместе с прошлыми пилюлями, новая приезжает с новыми
    set({ ...patch, old: st.pills, oldTop: topMoves ? st.top : null, topBelt: topMoves ? st.belt + 1 : st.topBelt, pills, belt: st.belt + 1, lane: pills.length ? 'in' : 'out' })
    await live(sleep(pills.length ? IN_MS : OUT_MS))
    set({ old: [], oldTop: null, lane: pills.length ? 'hold' : 'none' })
  }
  async function run() {
    for (const b of beats) {
      if (b.t === 'say') { if (b.reset) set({ pills: st.pills.map(p => ({ ...p, s: '', fill: 0 })) }); await say(b.text) }
      else if (b.t === 'ask' || b.t === 'reply') await typed(b)
      else if (b.t === 'mean') { set({ top: st.top ? { ...st.top, ru: b.ru } : st.top }); await say(b.text) }
      else if (b.t === 'pills') await belt(b.pills.map(p => ({ ...p, fill: 0, s: '' })), { at: steps.indexOf(b.step) + 1, picked: -1 })
      else if (b.t === 'demo') await demo(b)
      else if (b.t === 'you') {
        const i = await live(you())
        picks[b.step] = st.pills[i].en
        dot(b.step, 1)
        const after = b.afterPick?.[st.pills[i].en]
        await live(sleep(DONE_MS))
        await belt([], b.keep ? { picked: -1 } : { picked: -1, top: null }) // ответ засчитан — пилюли и их фраза сверху уезжают вместе, не висят над следующей репликой (владелец 2026-12-10, 2026-12-17); keep — фраза остаётся следующему шагу
        await say(after)
      } else if (b.t === 'fork') { // первый проход позади: Пит спрашивает, пилюли-выбор уже можно нажать (не дожидаясь конца его реплики)
        await belt(b.pills.map(p => ({ ...p, fill: 0, s: '' })), { fork: true, top: null, sub: '', picked: -1 })
        const turnDone = you()
        say(b.text).catch(() => {})
        const i = await live(turnDone)
        await live(sleep(DONE_MS))
        if (b.pills[i]?.go === 'cafe') { set({ sub: '', phase: 'talk' }); return { done: true, picks, cafe: true } }
        await belt([], { picked: -1, fork: false })
      } else if (b.t === 'leave') set({ sub: '', ...(b.keep ? {} : { top: null }) })
      else if (b.t === 'quick') { // второй проход: вопрос кафе текстом и голосом Пита; ответ ученик говорит сам (ухо на пилюле — послушать)
        const mine = b.pills.findIndex(p => p.en === picks[b.step]), order = b.pills.map(p => ({ ...p }))
        if (mine >= 0) { const [m] = order.splice(mine, 1); order.splice(order.length > 1 ? Math.floor(order.length / 2) : 0, 0, m) } // свой прошлый ответ — в середине
        const tokens = tokensOf(b.text)
        await belt(order.map(p => ({ ...p, fill: 0, s: '' })), { quick: true, top: { text: b.text, ru: b.ru ?? '', tokens, shown: tokens.length, hidden: false }, sub: '', picked: -1, at: steps.indexOf(b.step) + 1 })
        await say(b.text) // вопрос кафе звучит голосом Пита (владелец 2026-12-10), ответ он сам не говорит
        const i = await live(you())
        picks[b.step] = st.pills[i].en
        dot(b.step, 2)
        await live(sleep(DONE_MS))
        await belt([], { picked: -1, top: null })
      }
    }
    if (st.quick) set({ dots: st.dots.map(() => 2) })
    set({ sub: '', phase: 'talk' })
    return { done: true, picks }
  }
  return {
    start: () => run().catch(e => { if (e === STOP) return { done: false, picks }; throw e }),
    /** Касание пилюли (listen — касание уха во втором проходе: сначала послушать Пита) → принято (true) или проигнорировано (false) */
    tap(i, listen = false) {
      if (!turn || !st.pills[i]) return false
      const t = now()
      if (t - tapAt < TAP_GAP_MS) return false // офсет срабатывания: частые касания не перезапускают фразу Пита (владелец 2026-12-17)
      const p = st.pills[i]
      if (st.picked === i && (p.s === 'lit' || (p.s === 'lit ear' && !listen))) return false // уже выбрана: Пит говорит её или идёт запись — повторное касание ничего не перезапускает
      tapAt = t
      choose(i, 0, listen)
      return true
    },
    heard: { word: (index, draft) => { if (!turn || st.picked < 0 || draft) return; const n = hearWords(st.pills[st.picked].en); const f = Math.min(1, (index + 1) / n); if (f > st.pills[st.picked].fill) pill(st.picked, { fill: f }) }, phrase: i => { if (turn && i === st.picked) finish(i) }, stray: () => stray(), off: () => { set({ tapOnly: true }); if (turn && st.picked >= 0 && !voice.speaking()) finish(st.picked) } },
    /** Пропустить текущую реплику Пита (касание по Питу) */
    skip() { if (!turn) voice.stop() },
    stop() { dead = true; clearListen(); voice.stop(); hear.stop(); const t = turn; turn = null; t?.done(-1) },
    state: () => st,
  }
}
const hearWords = text => Math.max(1, String(text ?? '').split(/\s+/).filter(Boolean).length)
