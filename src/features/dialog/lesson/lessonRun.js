// Ход репетиции с Питом: идёт по долям сценария (lessonScript.lessonBeats) и ведёт состояние экрана. Не React: экран даёт show(состояние), голос (lessonVoice), слух (lessonHear) и паузу sleep.
// Состояние: { top: { text, ru, tokens, shown, hidden } | null — фраза кафе сверху (печатается в такт голосу), sub — реплика Пита текстом (только если у неё нет озвучки),
//   pills: [{ en, ru, fill 0…1, s: '' | 'demo' | 'demo done' | 'lit' (выбрана: белая, «заряжается», Пит говорит) | 'lit ear' (микрофон включён: говори) | 'done' }],
//   old — прошлые пилюли, пока уезжают вверх, oldTop — фраза сверху, уезжающая вместе с ними, topBelt — ход ленты, с которого стоит нынешняя фраза сверху (по нему экран запускает её приезд); belt — номер хода ленты (растёт на каждый: прошлые уезжают, новые приезжают — одним движением), lane: 'none' | 'in' | 'hold' | 'out', phase: 'talk' | 'you', picked, tapOnly (слуха нет: касание = ответ), fork (развилка после первого прохода: пилюли-выбор «ещё раз / в кафе», только касанием), quick, at / of — номер шага, dots: [0 | 1 | 2] — точки шагов (половина — первый проход, целая — второй) }.
// Ход ученика в первом проходе: касание пилюли → Пит: «попробуй сказать» + фраза → слух включается сразу (HEAR_MS — только хвост его голоса), а пилюля «оживает» и звучит сигнал чуть позже (EAR_MS):
// кто начал говорить раньше сигнала, того уже слышат (владелец 2026-12-10) → слова заливают пилюлю → засчитано → через DONE_MS лента увозит сказанное (afterAnswer; владелец 2026-12-26), Пит договаривает поверх движения.
// Пилюлю, которую Пит сам показал в этом шаге (demo), он после касания НЕ повторяет: микрофон включён сразу (владелец 2026-12-18). Второго прохода и развилки нет. resume — продолжение после выхода: с первого непройденного шага.
// Говорит, не выбрав, — Пит просит сначала выбрать. Микрофон не запирает: не расслышали LISTEN_MS — Пит говорит фразу сам, ещё раз — ответ принят. tap(i, listen) → true/false (принято или нет: после принятого касания ещё TAP_GAP_MS остальные игнорируются) / skip() зовёт экран. Итог start(): { done, picks, cafe? } (cafe — на развилке выбрано «в кафе»).
import { tokensOf, tokenStarts, shownAt } from '../ui/dialogTyping.js'
import { createIdle } from './lessonIdle.js'

export const MORPH_MS = 1100 // длительность морфинга кнопки в кружок (как transition в dialog-lesson.css)
export const RESUME_ICON = 2 // с какого пройденного шага кнопка перевода уже была показана (третий перевод — в конце второго шага): продолжение сразу с кружком; раньше — кнопка ещё впереди и появится по сценарию
export const QUICK_MS = 180 // английская фраза сразу после подводки («тебе говорят»): Пит начинает говорить, пока лента ещё едет, а фраза проявляется на месте за 250 мс
export const DEMO_PICK_MS = 400 // Пит «выбрал» свою пилюлю (фиолетовая рамка и лёгкий оттенок), потом говорит её
export const BLINK_MS = 1100 // два моргания кружка (plsnTrBlink в dialog-lesson.css)
export const FREE_TR = 2 // сколько переводов фразы сверху идут без скрытия
export const LISTEN_MS = 12000, IN_MS = 950, OUT_MS = 950, /* ход ленты в CSS — 900 мс (plsnIn/plsnOut/plsnBelt), 50 мс запаса на старт анимации: следующая реплика Пита начинается только на остановленном конвейере */ DONE_MS = 550 /* ответ засчитан: заливка и pillWin видны, потом лента увозит сказанное (владелец 2026-12-26: «не сильно рано, но не так поздно») */, STRAY_GAP_MS = 7000, TAP_GAP_MS = 700, HEAR_MS = 110, EAR_MS = 230
const STOP = Symbol('stop')

export function createLessonRun({ beats, noTap = '', tries = [], resume = null, idle = [], hideTr = [], tr = { isOpen: () => true, hide() {} }, show, voice, hear, sleep = ms => new Promise(r => setTimeout(r, ms)), now = () => Date.now(), setTimer = setTimeout, clearTimer = clearTimeout }) {
  const steps = [...new Set(beats.filter(b => b.t === 'you').map(b => b.step))]
  let st = { top: null, sub: '', pills: [], old: [], oldTop: null, topBelt: 0, trMode: resume?.tr?.mode ?? ((resume?.step ?? 0) >= RESUME_ICON ? 'icon' : 'none'), dim: false, blink: false, nudge: false, belt: 0, lane: 'none', phase: 'talk', picked: -1, tapOnly: false, fork: false, quick: false, at: 0, of: steps.length, dots: steps.map(() => 0) }
  let dead = false, turn = null, stale = false /* фраза сверху отыграла и уедет следующим ходом ленты */, lifted = false /* сказанное уже увезено: следующая фраза проявляется на месте, без второго хода */, lifting = null, demoAt = -1, strayAt = -Infinity, tapAt = -Infinity, listenTimer = 0, tryN = 0
  const picks = {}
  let trSeen = 0 // переводов фразы сверху, прозвучавших в начале: первые FREE_TR идут всегда, перед следующим Пит говорит hideTr и перевод скрывается (st.trMode: big → morph → icon)
  const set = patch => { st = { ...st, ...patch }; if (!dead) show(st) }
  const waiting = createIdle({ setTimer, clearTimer, onNudge: nudge => { if (nudge !== st.nudge) set({ nudge }) }, onRemind: () => remind() })
  const pill = (i, patch) => set({ pills: st.pills.map((p, k) => (k === i ? { ...p, ...patch } : p)) })
  const live = async p => { const r = await p; if (dead) throw STOP; return r }
  const say = async (text, o) => { if (!text) return true; set({ sub: subOf(text) }); hear.mute(true); return live(voice.say(text, o)) }
  const subOf = text => (voice.hitOf(text) ? '' : text) // субтитры над Питом скрыты (владелец 2026-12-09); текст — только когда реплика не озвучена, иначе урок шёл бы молча
  const starts = (text, hit) => { const tokens = tokensOf(text); return { tokens, at: tokenStarts(tokens, hit?.words, hit?.duration) } }
  // фраза сверху печатается в такт голосу (нет таймингов — равномерно по длительности)
  async function typed(b, quick = false) {
    const { tokens, at } = starts(b.text, voice.hitOf(b.text))
    const prev = st.top, carry = !!prev || !!st.pills.length // carry — на ленте стоит отыгранное (фраза, отвеченная пилюля): уедет тем же ходом, что привозит новую фразу
    const next = { text: b.text, ru: b.silent ? b.ru ?? '' : '', ruAll: b.ru ?? '', tokens, shown: b.silent ? tokens.length : 0, hidden: !!b.hidden, fast: quick && !carry }
    const inPlace = lifted && (!prev || prev.hidden) // лента только что увезла сказанное — привозить фразу вторым ходом нечем: проявляется на месте
    if (lifted) await live(lifting)
    stale = false; lifted = false
    // та же фраза уже стоит на экране (keep, затем шаг повторяет её текстом) — не уезжает и не въезжает заново, меняются только её данные
    if (prev && !prev.hidden && !next.hidden && prev.text === next.text) set({ top: { ...next, ru: next.ru || prev.ru, ruAll: next.ruAll || prev.ruAll, shown: b.silent ? tokens.length : prev.shown } })
    else if (inPlace) { set({ top: { ...next, fast: true }, oldTop: null, topBelt: st.topBelt + 1 }); await live(sleep(QUICK_MS)) }
    else { // один ход ленты: прошлое уезжает вверх, новая фраза въезжает снизу. Пит говорит, только когда лента встала (после подводки — сразу)
      const belt = st.belt + 1, old = st.pills
      set({ top: next, oldTop: prev, topBelt: st.topBelt + 1, belt, old, pills: [], lane: old.length ? 'out' : st.lane })
      const settle = () => { if (st.belt === belt) set({ old: [], oldTop: null, lane: old.length ? 'none' : st.lane }) }
      if (quick) { if (carry) setTimer(settle, OUT_MS); await live(sleep(QUICK_MS)) }
      else { await live(sleep(IN_MS)); settle() }
    }
    if (b.silent) return
    const est = (ms, total) => Math.ceil((ms / Math.max(1, total)) * tokens.length)
    await say(b.text, { rate: b.rate ?? 1, onTime: (ms, total) => { const n = b.hidden ? 0 : at ? shownAt(at, ms) : est(ms, total); if (n !== st.top?.shown) set({ top: { ...st.top, shown: n } }) } })
    set({ top: { ...st.top, shown: b.hidden ? 0 : tokens.length } })
  }
  // Смысл фразы сверху: перевод появляется под ней (виден, если открыт). Первые FREE_TR переводов — показаны и звучат всегда, кнопки нет (trMode 'none'). Третий перевод Пит проговаривает, потом объясняет (hideTr, три реплики):
  // кнопка появляется только перед третьей («на эту кнопку»): пилюля с текстом, пульсирует и пускает волны ('appear'), остальной экран бледнее (st.dim); перевод гаснет сразу после первой; после третьей — морфинг в кружок ('morph'), по его концу — 'icon' и экран возвращается.
  // Дальше голосом — только при открытом переводе. Без перевода (ru пусто) — это объяснение Пита, оно звучит всегда.
  const forced = () => st.trMode === 'none'
  async function mean(b) {
    set({ top: st.top ? { ...st.top, ru: b.ru } : st.top })
    const third = !!b.ru && st.trMode === 'none' && trSeen >= FREE_TR
    if (!b.ru || forced() || tr.isOpen()) await say(b.text) // перевод третьей фразы звучит ДО объяснения
    if (!third) { if (b.ru && st.trMode === 'none') trSeen += 1; return }
    const [a, m, e] = hideTr
    await say(a); tr.hide?.() // «давай я скрою перевод» договорено — перевод сразу плавно гаснет
    await say(m) // кнопки ещё нет: она появляется прямо перед словами «на эту кнопку»
    set({ trMode: 'appear', dim: true }) // пилюля с текстом вырастает, пульсирует и пускает волны, остальной экран бледнее
    await say(e)
    set({ trMode: 'morph' }) // после третьей — морфинг в кружок
    await live(sleep(MORPH_MS))
    set({ trMode: 'icon', dim: false, blink: true }) // кружок встал на место и моргает два раза (один раз: при продолжении репетиции blink не ставится)
    setTimer(() => set({ blink: false }), BLINK_MS)
  }
  async function leave(b, more) { // реплика-ответ отыграла: уедет тем же ходом, что привозит следующее; в конце разговора — сразу
    set({ sub: '' })
    if (b.keep || !st.top) return
    if (more) stale = true
    else await belt([], { top: null })
  }
  // Ответ засчитан (владелец 2026-12-26: «конвейер должен подниматься через небольшой офсет»). Дальше без слов Пита идёт новое — увезёт и привезёт один ход (typed / pills); иначе лента увозит сказанное
  // сразу, а Пит договаривает поверх движения. keepTop — фраза сверху остаётся (keep или следующая доля повторяет её тем же текстом)
  async function afterAnswer(b, rest, after) {
    const nx = rest.find(x => x.t !== 'leave'), phrase = rest.find(x => x.t === 'ask' || x.t === 'reply')
    const same = !!st.top && !st.top.hidden && phrase?.text === st.top.text
    const oneMove = !after && (nx?.t === 'pills' || (!b.keep && !same && (nx?.t === 'ask' || nx?.t === 'reply')))
    if (oneMove) { set({ picked: -1 }); return }
    lifted = true; stale = false
    lifting = belt([], b.keep || same ? { picked: -1 } : { picked: -1, top: null })
    lifting.catch(() => null) // выход из репетиции посреди хода — не ошибка
  }
  async function demo(b) {
    const { tokens, at } = starts(b.text, voice.hitOf(b.text))
    pill(b.index, { s: 'demo pick', fill: 0 })
    await live(sleep(DEMO_PICK_MS))
    pill(b.index, { s: 'demo' })
    await say(b.text, { onTime: (ms, total) => { const f = (at ? shownAt(at, ms) : Math.ceil((ms / Math.max(1, total)) * tokens.length)) / tokens.length; if (f !== st.pills[b.index]?.fill) pill(b.index, { fill: f }) } })
    pill(b.index, { fill: 1, s: 'demo done' })
    if (forced() || tr.isOpen()) await say(b.mean) // перевод своей пилюли — тоже по состоянию перевода
  }
  const clearListen = () => { clearTimer(listenTimer); listenTimer = 0 }
  function finish(i) {
    if (!turn) return
    const t = turn
    turn = null; clearListen(); waiting.stop(); hear.mute(true); voice.stop()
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
    waiting.stop(); hear.mute(true)
    const silent = i === demoAt && !listen && !again // эту пилюлю Пит только что показал сам — не повторяет
    if (silent && off()) { set({ picked: i }); finish(i); return }
    set({ picked: i, sub: '', pills: st.pills.map((p, k) => ({ ...p, s: k === i ? (silent ? 'lit ear' : 'lit') : '', fill: 0 })) })
    if (!silent) voice.warm?.(st.pills[i].en) // фраза пилюли прогревается, пока звучит подводка «попробуй сказать»: между ними нет паузы на загрузку буфера
    if (!silent) {
      const nag = again && !t.reminded ? idle[1] ?? '' : '' // долго молчит с выбранной пилюлей: «скажи эту фразу вслух» перед повтором фразы, один раз за шаг
      if (nag) t.reminded = true
      const lead = !again && tries.length ? tries[tryN++ % tries.length] : nag
      if (lead) { set({ sub: subOf(lead) }); await voice.say(lead, { tight: true }); if (!mine()) return }
      set({ sub: '' })
      await voice.say(st.pills[i].en)
      if (!mine()) return
      await sleep(HEAR_MS) // хвост голоса Пита из динамика не должен попасть в слух
      if (!mine()) return
      if (off()) { finish(i); return }
    }
    hear.arm(st.pills, i); hear.mute(false) // слух уже принимает — раньше сигнала «говори»
    if (!silent) { await sleep(EAR_MS); if (!mine()) return; set({ pills: st.pills.map((p, k) => (k === i ? { ...p, s: 'lit ear' } : p)) }) }
    waiting.arm(false)
    listenTimer = setTimer(() => { if (!mine()) return; if (again) finish(i); else choose(i, 1) }, LISTEN_MS)
  }
  // Долго молчит, не выбрав пилюлю: Пит напоминает (один раз за шаг); на это время слух молчит
  async function remind() {
    const t = turn
    if (!t || t.reminded || st.picked >= 0 || hear.isOff() || st.tapOnly || voice.speaking() || !idle[0]) return
    t.reminded = true
    const token = ++t.token
    set({ sub: subOf(idle[0]) }); hear.mute(true)
    await voice.say(idle[0])
    if (!dead && turn === t && t.token === token) { set({ sub: '' }); hear.mute(false); waiting.arm(false) }
  }
  // Повторное касание слушающей пилюли: выбор снят, слушаем снова все варианты
  function cancel() {
    turn.token += 1; clearListen(); voice.stop(); hear.mute(true)
    set({ picked: -1, sub: '', pills: st.pills.map(p => ({ ...p, s: '', fill: 0 })) })
    if (!hear.isOff()) { hear.arm(st.pills, -1); hear.mute(false) }
    waiting.arm(true)
  }
  async function stray() {
    const t = turn
    if (!t || st.picked >= 0 || voice.speaking() || now() - strayAt < STRAY_GAP_MS || !noTap) return
    strayAt = now()
    const token = ++t.token
    waiting.stop(); set({ sub: subOf(noTap) }); hear.mute(true)
    await voice.say(noTap)
    if (!dead && turn === t && t.token === token) { set({ sub: '' }); hear.mute(false); waiting.arm(true) }
  }
  function you() {
    return new Promise(done => {
      turn = { done, token: 0 }
      set({ phase: 'you', picked: -1, sub: '', pills: st.pills.map(p => ({ ...p, s: '', fill: 0 })) })
      if (!hear.isOff()) { hear.arm(st.pills, -1); hear.mute(false) }
      waiting.arm(true)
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
  // Продолжение после выхода (resume = { step — сколько шагов уже пройдено, picks }; владелец 2026-12-19): пройденные шаги не повторяются — идём с доли сразу за последним засчитанным ответом
  function resumeAt() {
    const n = Math.min(resume?.step ?? 0, steps.length) // все шаги засчитаны (вышел на прощании) — идём с реплик после последнего ответа, его не спрашиваем снова
    const k = n > 0 ? beats.findLastIndex(b => b.t === 'you' && b.step === steps[n - 1]) : -1
    if (k < 0) return 0
    Object.assign(picks, resume.picks ?? {})
    trSeen = beats.slice(0, k + 1).filter(x => x.t === 'mean' && x.ru).length // переводов фразы сверху, уже прозвучавших до точки продолжения
    const kept = beats[k].keep ? beats.slice(0, k).findLast(b => b.t === 'ask' || b.t === 'reply') : null // фраза сверху, которую прошлый шаг оставил следующему
    const tokens = kept ? tokensOf(kept.text) : null
    set({ at: n, dots: st.dots.map((d, i) => (i < n ? 2 : d)), ...(kept ? { top: { text: kept.text, ru: kept.ru ?? '', ruAll: kept.ru ?? '', tokens, shown: kept.hidden ? 0 : tokens.length, hidden: !!kept.hidden } } : {}) })
    return k + 1
  }
  async function run() {
    const list = beats.slice(resumeAt())
    for (const [k, b] of list.entries()) {
      const nx = list[k + 1], more = () => list.slice(k + 1).some(x => x.t === 'ask' || x.t === 'reply' || x.t === 'pills')
      if (nx) voice.warm?.(nx.text ?? nx.mean) // следующая реплика прогревается, пока звучит эта (подводка → фраза без паузы)
      if (b.t === 'say') { if (b.reset) set({ pills: st.pills.map(p => ({ ...p, s: '', fill: 0 })) }); await say(b.text, nx && (nx.t === 'ask' || nx.t === 'reply' || nx.t === 'demo') ? { tight: true } : undefined) } // подводка перед фразой («тебе говорят», «я скажу так») кончается на последнем слове, без хвоста тишины файла (владелец 2026-12-21)
      else if (b.t === 'ask' || b.t === 'reply') await typed(b, !b.silent && list[k - 1]?.t === 'say')
      else if (b.t === 'mean') await mean(b)
      else if (b.t === 'pills') { if (lifted) await live(lifting); lifted = false; await belt(b.pills.map(p => ({ ...p, fill: 0, s: '' })), { at: steps.indexOf(b.step) + 1, picked: -1, ...(stale ? { top: null } : {}) }); stale = false }
      else if (b.t === 'demo') await demo(b)
      else if (b.t === 'you') {
        demoAt = b.demo ?? -1
        const i = await live(you())
        demoAt = -1
        picks[b.step] = st.pills[i].en
        dot(b.step, 2)
        const after = b.afterPick?.[st.pills[i].en]
        await live(sleep(DONE_MS))
        await afterAnswer(b, list.slice(k + 1), after)
        await say(after)
      } else if (b.t === 'leave') await leave(b, more())
    }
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
      if (st.picked === i && p.s === 'lit') return false // уже выбрана и Пит её говорит: повторное касание ничего не перезапускает
      tapAt = t
      if (st.picked === i && p.s === 'lit ear' && !listen) { cancel(); return true } // идёт запись — касание той же пилюли выключает микрофон
      choose(i, 0, listen)
      return true
    },
    heard: { word: (index, draft) => { if (!turn || st.picked < 0 || draft) return; const n = hearWords(st.pills[st.picked].en); const f = Math.min(1, (index + 1) / n); if (f > st.pills[st.picked].fill) pill(st.picked, { fill: f }) }, phrase: i => { if (turn && i === st.picked) finish(i) }, voice: () => waiting.voice(now()), stray: () => stray(), off: () => { set({ tapOnly: true }); if (turn && st.picked >= 0 && !voice.speaking()) finish(st.picked) } },
    /** Пропустить текущую реплику Пита (касание по Питу) */
    skip() { if (!turn) voice.stop() },
    /** Ученик нажал кнопку перевода: отсчёт простоя сначала */
    touch() { if (turn) waiting.arm(st.picked < 0) },
    stop() { dead = true; clearListen(); waiting.stop(); voice.stop(); hear.stop(); const t = turn; turn = null; t?.done(-1) },
    state: () => st,
    picks: () => ({ ...picks }),
  }
}
const hearWords = text => Math.max(1, String(text ?? '').split(/\s+/).filter(Boolean).length)
