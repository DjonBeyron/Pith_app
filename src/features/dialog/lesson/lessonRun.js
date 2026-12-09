// Ход «урока с Питом»: идёт по долям сценария (lessonScript.lessonBeats) и ведёт состояние экрана. Не React: экран даёт show(состояние), голос (lessonVoice), слух (lessonHear) и паузу sleep.
// Состояние: { top: { text, ru, tokens, shown, hidden } | null — фраза кафе сверху (печатается в такт голосу), sub — что сейчас говорит Пит, pills: [{ en, ru, fill 0…1, s: '' | 'demo' | 'lit' | 'done' }],
//   lane: 'none' | 'in' | 'hold' | 'out', phase: 'talk' | 'you', picked, tapOnly (слуха нет: касание = ответ), quick, at / of — номер шага }.
// Ход ученика: касание пилюли → Пит повторяет её → слух ждёт фразу (слова заливают пилюлю) → фиолетовая. Говорит, не выбрав, — Пит просит сначала выбрать. Микрофон не запирает:
// не расслышали LISTEN_MS — Пит повторяет фразу, ещё раз не расслышали — ответ принят. tap(i) / skip() зовёт экран. Итог start(): { done, picks: { шаг: ответ } }.
import { tokensOf, tokenStarts, shownAt } from '../ui/dialogTyping.js'

export const LISTEN_MS = 8000, IN_MS = 900, OUT_MS = 700, DONE_MS = 650, STRAY_GAP_MS = 7000
const STOP = Symbol('stop')

export function createLessonRun({ beats, noTap = '', show, voice, hear, sleep = ms => new Promise(r => setTimeout(r, ms)), now = () => Date.now(), setTimer = setTimeout, clearTimer = clearTimeout }) {
  const steps = [...new Set(beats.filter(b => b.t === 'you').map(b => b.step))]
  let st = { top: null, sub: '', pills: [], lane: 'none', phase: 'talk', picked: -1, tapOnly: false, quick: false, at: 0, of: steps.length }
  let dead = false, turn = null, strayAt = -Infinity, listenTimer = 0
  const picks = {}
  const set = patch => { st = { ...st, ...patch }; if (!dead) show(st) }
  const pill = (i, patch) => set({ pills: st.pills.map((p, k) => (k === i ? { ...p, ...patch } : p)) })
  const live = async p => { const r = await p; if (dead) throw STOP; return r }
  const say = async (text, o) => { if (!text) return true; set({ sub: text }); hear.mute(true); return live(voice.say(text, o)) }
  const starts = (text, hit) => { const tokens = tokensOf(text); return { tokens, at: tokenStarts(tokens, hit?.words, hit?.duration) } }
  // фраза сверху печатается в такт голосу (нет таймингов — равномерно по длительности)
  async function typed(b) {
    const { tokens, at } = starts(b.text, voice.hitOf(b.text))
    set({ top: { text: b.text, ru: '', tokens, shown: b.silent ? tokens.length : 0, hidden: !!b.hidden } })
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
  // выбрана пилюля: Пит повторяет её, потом слух (или сразу ответ, если слуха нет)
  async function choose(i, again = 0) {
    const t = turn
    if (!t || t.quick) return
    const token = ++t.token
    clearListen()
    set({ picked: i, pills: st.pills.map((p, k) => ({ ...p, s: k === i ? 'lit' : '', fill: 0 })) })
    hear.mute(true)
    await voice.say(st.pills[i].en)
    if (dead || turn !== t || t.token !== token) return
    if (st.tapOnly || hear.isOff()) { finish(i); return }
    set({ pills: st.pills.map((p, k) => (k === i ? { ...p, s: 'lit ear' } : p)) })
    hear.arm(st.pills, i); hear.mute(false)
    listenTimer = setTimer(() => { if (turn !== t || t.token !== token) return; if (again) finish(i); else choose(i, 1) }, LISTEN_MS)
  }
  async function stray() {
    const t = turn
    if (!t || t.quick || st.picked >= 0 || voice.speaking() || now() - strayAt < STRAY_GAP_MS || !noTap) return
    strayAt = now()
    const token = ++t.token
    set({ sub: noTap }); hear.mute(true)
    await voice.say(noTap)
    if (!dead && turn === t && t.token === token) hear.mute(false)
  }
  function you(b, quick = false) {
    return new Promise(done => {
      turn = { done, token: 0, quick }
      set({ phase: 'you', picked: -1, sub: '', pills: st.pills.map(p => ({ ...p, s: '', fill: 0 })) })
      if (!hear.isOff()) { hear.arm(st.pills, -1); hear.mute(false) }
    })
  }
  async function run() {
    for (const b of beats) {
      if (b.t === 'say') { if (b.reset) set({ pills: st.pills.map(p => ({ ...p, s: '', fill: 0 })) }); await say(b.text) }
      else if (b.t === 'ask' || b.t === 'reply') await typed(b)
      else if (b.t === 'mean') { set({ top: st.top ? { ...st.top, ru: b.ru } : st.top }); await say(b.text) }
      else if (b.t === 'pills') { set({ pills: b.pills.map(p => ({ ...p, fill: 0, s: '' })), lane: 'in', at: steps.indexOf(b.step) + 1 }); await live(sleep(IN_MS)); set({ lane: 'hold' }) }
      else if (b.t === 'demo') await demo(b)
      else if (b.t === 'you') {
        const i = await live(you(b))
        picks[b.step] = st.pills[i].en
        await live(sleep(DONE_MS))
        await say(b.afterPick?.[st.pills[i].en])
      } else if (b.t === 'leave') { set({ lane: 'out', sub: '' }); await live(sleep(OUT_MS)); set({ lane: 'none', pills: [], picked: -1, ...(b.keep ? {} : { top: null }) }) }
      else if (b.t === 'quick') {
        const mine = b.pills.findIndex(p => p.en === picks[b.step]), order = b.pills.map((p, k) => ({ ...p, mine: k === mine }))
        if (mine >= 0) { const [m] = order.splice(mine, 1); order.splice(order.length > 1 ? Math.floor(order.length / 2) : 0, 0, m) } // свой прошлый ответ — в середине
        set({ quick: true, top: null, sub: '', pills: order.map(p => ({ ...p, fill: 0, s: '' })), lane: 'in' })
        const turnDone = you(b, true)
        say(b.text, { rate: b.rate }).then(() => { if (turn && !dead) hear.mute(false) }, () => {})
        const i = await live(turnDone)
        picks[b.step] = st.pills[i].en
        await live(sleep(DONE_MS))
        set({ lane: 'out' }); await live(sleep(OUT_MS)); set({ lane: 'none', pills: [], picked: -1 })
      }
    }
    set({ sub: '', phase: 'talk' })
    return { done: true, picks }
  }
  return {
    start: () => run().catch(e => { if (e === STOP) return { done: false, picks }; throw e }),
    /** Касание пилюли */
    tap(i) { if (!turn || !st.pills[i]) return; if (turn.quick) finish(i); else choose(i) },
    heard: { word: (index, draft) => { if (!turn || st.picked < 0 || draft) return; const n = hearWords(st.pills[st.picked].en); const f = Math.min(1, (index + 1) / n); if (f > st.pills[st.picked].fill) pill(st.picked, { fill: f }) }, phrase: i => { if (turn && (turn.quick || i === st.picked)) finish(i) }, stray: (i, whole) => { if (turn?.quick) { if (whole) finish(i) } else stray() }, off: () => { set({ tapOnly: true }); if (turn && st.picked >= 0 && !voice.speaking()) finish(st.picked) } },
    /** Пропустить текущую реплику Пита (касание по Питу) */
    skip() { if (!turn) voice.stop() },
    stop() { dead = true; clearListen(); voice.stop(); hear.stop(); const t = turn; turn = null; t?.done(-1) },
    state: () => st,
  }
}
const hearWords = text => Math.max(1, String(text ?? '').split(/\s+/).filter(Boolean).length)
