import { useEffect, useRef } from 'react'
import { TRAVEL_MS, SPEED, ENTER_Y, EXIT_Y, pillFill } from './wordLaneTimeline.js'
import { createPool } from './wordLanePool.js'
import { createFillView } from './wordLaneFillView.js'
import { createStudentGame, stepStudent, isClaimable, liveRep, resumeIdx, finOf } from './wordLaneStudent.js'
import { createVoiceGate } from './wordLaneVoiceGate.js'
import { snapPill, missPill, dictorFillMs } from './wordLaneSnap.js'
import { runOrderScene } from './wordLaneOrderScene.js'
import { riseRep } from './wordLaneDictorRise.js'
import { runMirrorScene } from './wordLaneMirrorScene.js'
import { trioStep, shiftMs } from '../../../pitrace/raceTapTrio.js'
import { introStopTracker } from '../../../pitrace/intro/introStop.js'
import { passPop } from './wordLanePassPop.js'
import { createDodgeDrive } from '../../../pitrace/raceDodgeDrive.js'
import { createDodgeUp } from '../../../pitrace/raceDodgeUp.js'
import { runReverseTurn, revBack } from '../../../pitrace/raceReverseTurn.js'
import { revTimes, convSpeed } from '../../../pitrace/raceReverseTimes.js'
import { isWeakDevice } from '../../../../shared/lib/deviceTier.js'
import { runPhraseScene } from '../../../pitrace/racePhraseScene.js'
import { logTrioTap } from '../../../pitrace/raceTapTrioLog.js'
import { riseSimple } from '../../../pitrace/racePathShare.js' // доля пути в миг ответа ≥ 80 % — простой улёт без хлопка и искр
import { createRepGone } from './wordLaneRepGone.js'
import { pLog } from '../../../../shared/lib/debug.js'
import { frameTick, frameCancel, frameAfter } from './gameFrame.js' // общий цикл кадров игры: движок пилюль — «логика кадра» (после замеров размеров, до чистых записей)

// Движок пилюль игры «Повтори за диктором». ДВИЖЕНИЕ пилюль ведёт композитор (wordLaneMotion.js: одна линейная WAAPI-анимация на пилюлю — скорость конвейера постоянна), поэтому лаги основного
// потока на смартфонах (Vosk, React, щелчок с искрами) на ход не влияют. JS каждый кадр считает только логику и заливку. Пилюли — из пула (wordLanePool.js): живой повтор один (до трёх кусков) плюс догоняющие вниз пилюли предыдущих повторов.
// Что делает движок, определяет сцена (scene), которую меняет сценарий игры (useWordLaneFlow) на каждой ступени:
//  idle    — ничего не показано, пилюли в пуле;
//  dictor  — { plan (wordLaneDictor.planDictor) }: каждой пилюле плана — полёт, чтобы к началу её слова она была полностью открыта; заливка в такт речи (pillFill по кривой громкости клипа);
//            слово кончилось — щелчок и «огонёк» повтора, потом пилюли повтора взлетают вверх с вспышкой дорожки (wordLaneDictorRise.js) — ровно как у ученика после верного ответа; рот кота — по plan.mouth. Звук включает сценарий (по тем же временам);
//  student — { step, chunks, estMs, curves }: конвейер ученика (wordLaneStudent.js) — ОДИН живой повтор за раз: следующий выкатывается, когда предыдущий принят или не успели (и прошла пауза); события
//            (spawn / piece-ok / claim / snap / win / fail / miss / done; snap и win — в кадре, где заливка принятой пилюли доехала до 100 %) → пилюли и реакции fx. Заливка p всех пилюль повтора — ЦЕЛЬ, её считает шаг stepStudent, а на экран (paintFill) идёт значение, которое каждый кадр плавно догоняет цель (wordLaneFillView.js) —
//            голос показывает только пилюля ТЕКУЩЕГО куска («в процессе» — бледная, дышит с голосом: до подтверждения речи распознаванием — слегка, после — до 85 %); кусок, чьи слова произнесены, защёлкивается сразу (piece-ok →
//            data-lock, зелёная сплошная), не дожидаясь конца повтора; красная вспышка (miss) — на первом незащёлкнутом куске; «тень» слова внутри пилюли — лишь после неверно сказанного;
//  order   — { prompts, lanes, count }: раунд «Порядок» на время (wordLaneOrderScene.js) — на подсказку диктора выкатываются пилюли во всех дорожках, sceneApi.current.tap(lane) — тап ученика (у сцены student — nextTarget() для ручного режима);
//  mirror  — { layout }: «Дубль и зеркало» (wordLaneMirrorScene.js) — на остановившихся дорожках две ленты пилюль без полёта (Пит / ты); sceneApi.current.lit(side, i) подсвечивает звучащий кусок.
// fx — реакции игры: win(order, rect) — пилюля ученика принята (XP, нота, кот), miss() — чужое слово, fail(info) — не успел, mouth(level, code) — рот кота (code — форма по букве, у диктора), say(parts) — диктор называет подсказку (раунд «Порядок»), finished(locked) — ступень закончена.
const setApi = (ref, value) => { if (ref) ref.current = value } // ref приходит пропсом — меняем его вне компонента

export const GHOST_MS = 3000    // сколько «тень» слова держится после неверно сказанного
export const CONFIRM_MS = 1500  // речь считается подтверждённой, пока распознаватель что-то слышал не дольше столько мс назад
export const CAT_LEAD_MS = 700  // кот выскакивает за столько до начала голоса диктора (пружина 0,55 с)
export const PIT_ECHO_MS = 500   // после реплики Пита эхо комнаты ещё слышно: ворота голоса закрыты и столько мс после конца реплики
export const CAT_TAIL_MS = 500  // и торчит ещё столько после его конца

export function useWordLanePills(rootRef, { scene, levels, fx, live, sceneApi, trio = null, dodge = false }) { // dodge — «Гонка», режим «Говорю»: Пит стоит под дорожкой пилюли и уворачивается (pitrace/raceDodgeDrive.js); trio — «Гонка», режим «Тапаю» (raceTapTrio.js): { seed, words, pool } — слово едет тремя пилюлями; решается на старте ступени
  const fxRef = useRef(fx)
  const liveRef = useRef(live)
  const trioRef = useRef(trio)
  const dodgeRef = useRef(dodge)
  useEffect(() => { fxRef.current = fx; liveRef.current = live; trioRef.current = trio; dodgeRef.current = dodge })

  useEffect(() => {
    const root = rootRef.current
    if (!root) return undefined
    const pool = createPool(root)
    const dots = [...root.querySelectorAll('[data-dot]')]
    const setDots = n => dots.forEach((d, i) => { d.classList.remove('wlDot--on'); d.style.display = i < n ? '' : 'none' })
    const light = i => dots[i]?.classList.add('wlDot--on')
    const kind = scene?.kind ?? 'idle'
    if (kind === 'idle') { setDots(3); return () => pool.giveAll() }
    if (kind === 'reverse') { // разворот в реверс (проход A → B) или назад (церемония Мии после B): три пилюли со стрелками (pitrace/raceReverseTurn.js)
      setDots(0)
      const sp = scene.speed ?? convSpeed.v // скорость разворота зафиксирована на стадии (директор считает по ней длину стадии)
      const back = !!scene.back, fast = isWeakDevice() || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
      let stop = () => {}, timer = 0
      const wait = 0 // v3.3.277: пилюли разворота стартуют СРАЗУ (раньше ждали, пока Пит договорит), чтобы на скорости конвейера успеть за диалоги; было:  Пит (или Мия, уходящая с коробкой) ещё говорит — разворот начинается, когда он начнёт реплику про реверс: анимация и реплика идут вместе, не наползая на прошлое
      const t0 = performance.now()
      if (back) revBack.busy = true // три ноты церемонии ждут конца разворота (useRaceActs.countWait)
      const go = () => {
        const tail = pool.tail?.()
        if (back ? performance.now() - t0 < 300 || (fxRef.current?.pitBusy?.() ?? 0) > revTimes(sp).lead : tail != null && tail < 30 && performance.now() - t0 < wait + 800) { timer = setTimeout(go, back ? 100 : 60); return } // назад — за REV_BACK_LEAD_MS до конца диалогов Мии и Пита (пилюли приезжают и разворачиваются под её последнюю реплику, после неё нет тишины, владелец v3.3.270); вперёд — доезжающая пилюля прошлой ступени не мешает (не дольше 0,8 с)
        stop = runReverseTurn({ pool, root, fast, back, speed: sp, hold: back ? null : () => !!fxRef.current?.switching?.() })
      }
      timer = setTimeout(go, wait)
      return () => { clearTimeout(timer); stop(); revBack.busy = false; pool.giveAll() }
    }

    // ---------- диктор ----------
    if (kind === 'dictor') {
      const { plan } = scene
      setDots(plan.reps.length)
      const t0 = scene.at
      const held = plan.pills.map(p => ({ p, k: pool.take(p.lane, { atMs: performance.now() - t0 - (p.at - TRAVEL_MS), curve: p.curve }), snapped: false }))
      held.forEach(h => { if (h.k != null) pool.attr(h.k, 'data-lock') }) // у диктора заливка всегда «настоящая»
      let raf = 0
      const peeked = new Set()
      const tick = () => {
        const t = performance.now() - t0
        for (const r of plan.reps) { // кот выскакивает ЗАРАНЕЕ — к началу голоса пружина уже отыграла и видно, как открывается рот
          if (!peeked.has(r.idx) && t >= r.at - CAT_LEAD_MS) { peeked.add(r.idx); fxRef.current?.peek?.(Math.max(0, r.at - t) + r.ms + CAT_TAIL_MS) }
        }
        for (const h of held) {
          if (h.k == null) continue
          pool.paintFill(h.k, pillFill(t, h.p.at, dictorFillMs(h.p.ms), h.p.curve)) // заливка доходит до 100 % к моменту щелчка (чуть раньше конца слова), а не после него
          if (!h.snapped && t >= h.p.at + dictorFillMs(h.p.ms)) {
            h.snapped = true
            const lastPiece = h.p.chunk === plan.reps[h.p.rep].parts.at(-1)
            snapPill(pool.el(h.k), h.p.lane, { full: lastPiece }) // вспышка — один раз на повтор (когда он договорён), у остальных кусков только хлопок и пузыри наружу
            if (lastPiece) { light(h.p.rep); riseRep(pool, held, h.p.rep) } // повтор договорён — «огонёк», пилюли Пита взлетают как у ученика после верного ответа (вспышка дорожки + взлёт)
          }
        }
        fxRef.current?.mouth?.(plan.mouth(t), plan.mouthCode(t)) // рот: громкость решает, звучит ли слово, буквы — какой формы рот (на «о» круглый)
        raf = frameTick(tick)
      }
      raf = frameTick(tick)
      return () => { frameCancel(raf); pool.giveAll() }
    }

    // ---------- «Встряхнём память», этап «Фразы»: широкие пилюли на одной ленте (своя сцена, pitrace/racePhraseScene.js) ----------
    if (kind === 'student' && scene.step?.phrases) {
      setDots(0)
      const run = runPhraseScene({ pool, root, scene, fxRef, raf: frameTick, caf: frameCancel })
      setApi(sceneApi, run.api)
      return () => { run.stop(); setApi(sceneApi, null); pool.giveAll() }
    }

    // ---------- ученик ----------
    if (kind === 'student') {
      const { chunks, estMs, curves } = scene
      const tr = trioRef.current ? trioStep(scene.step, trioRef.current) : null // режим тапа в гонке: три пилюли на слово (верная + две чужие), верная — обычная пилюля без ловушки
      const step = tr ? tr.step : scene.step
      setDots(step.reps.length)
      const g = createStudentGame({ step, chunks, estMs, maxTries: step.maxTries, from: scene.from ?? 0 }) // from — «Продолжить» в гонке: с повтора, на котором была пауза (useWordLaneControls)
      const held = new Map() // id пилюли → номер в пуле
      const gone = createRepGone(held, fxRef) // «пилюля слова полностью ушла» → fx.gone (мягкие реплики Пита, wordLaneRepGone.js)
      g.seenSeq = liveRef.current.seq.length; g.seenMisses = liveRef.current.misses // слушатель стартует ещё в «твоей очереди» — слова до начала конвейера не считаем
      let raw = 0
      let level = 0                      // громкость ПОСЛЕ ворот: 0, пока голоса ученика нет (шум и эхо ноты не в счёт)
      let raf = 0
      let lastNow = performance.now()
      let claimedReps = 0
      const ghostUntil = new Map() // номер повтора → до какого момента показывать «тень» слова (только после неверно сказанного)
      const gate = createVoiceGate()
      let lastVoiceAt = -Infinity // когда ворота последний раз пропускали голос: заливка в течение 2 с после голоса объяснима (пауза внутри слова)
      const unexplained = new Set() // пилюли, по которым «налита без голоса» уже записано
      const view = createFillView() // экран догоняет цель заливки плавно, без ступенек
      const t0 = performance.now()
      const off = levels?.subscribe(l => { raw = l })
      const blind = !step.labels.length
      const dodger = dodgeRef.current && !tr ? (step.reverse ? createDodgeUp({ cat: root.parentElement?.querySelector('.wlCat'), peek: ms => fxRef.current?.peek?.(ms), lanes: step.reps.map(r => r.lane), from: scene.from ?? 0 }) : createDodgeDrive({ cat: root.parentElement?.querySelector('.wlCat'), lanes: step.reps.map(r => r.lane), from: scene.from ?? 0, peek: ms => fxRef.current?.peek?.(ms) })) : null // «Говорю» гонки: Пит ныряет / прыгает к дорожке следующей пилюли (pitrace/raceDodgeDrive.js)
      const intro = scene.step.pass ? { seen: liveRef.current.signal?.()?.pass ?? 0, stop: introStopTracker(scene.step) } : null // только игра-знакомство (ступень несёт step.pass): «не знаю» и ранняя остановка
      const decoys = [] // чужие пилюли тройки: { k (номер в пуле), lane, speed, born, end, hit }
      const shake = d => { const now = performance.now(), y = ENTER_Y + (SPEED * d.speed * (now - d.born)) / 1000; return y > 0 && y < EXIT_Y - 6 && now < d.end } // чужая пилюля ещё на экране?
      setApi(sceneApi, {
        resumeAt: () => resumeIdx(g), // пауза: с какого повтора «Продолжить» (useWordLaneControls.pause)
        nextTarget: () => (g.reps.filter(isClaimable)[0] ?? liveRep(g))?.target ?? null, // ручной режим: тап по микрофону = «сказал» ближайший повтор
        trio: !tr ? undefined : (lane, pt) => { // тап по дорожке в тройке: true — это верная дорожка (игра засчитает слово), false — чужая пилюля: дрожь и miss; pt — точка касания (журнал)
          const rep = g.reps.filter(isClaimable)[0]
          const d = rep && rep.lanes[0] === lane ? null : decoys.find(x => x.lane === lane && shake(x))
          logTrioTap(root, lane, pt, d ? 'чужая: ошибка' : rep && rep.lanes[0] === lane ? 'верная дорожка' : 'в игру (нет чужой на дорожке)')
          if (!d) return true
          if (d.pass) { if (rep) { rep.pass = true; d.tapped = true } return false } // знакомство: тап по варианту «не знаю» — слово уходит без ошибки (pitrace/intro/introPass.js)
          missPill(pool.el(d.k)); if (rep && !d.hit) fxRef.current?.miss?.({ rep })
          d.hit = true
          return false
        },
      })
      const lockPiece = pill => { const k = held.get(pill.id); if (k != null) pool.attr(k, 'data-lock') }
      const handle = e => {
        if (e.type === 'spawn') {
          fxRef.current?.spawn?.(e) // гонка: выезд пилюли — в журнал переходов «[start] переход …» (raceTransChron.js)
          if (!(step.reverse && tr)) fxRef.current?.peek?.(2600) // обратный конвейер на тапе: голова не торчит на выезде слов (трое слов по всем дорожкам — отпрыгивать некуда) // повтор выкатился — сейчас будет говорить ученик: кот уже на месте
          for (const p of e.pills) {
            const k = pool.take(p.lane, { atMs: performance.now() - t0 - p.spawnAt, curve: blind ? null : curves?.[p.chunk] ?? null, speed: p.speed, cap: e.rep.cap, edge: step.edge, quiet: step.quiet, wide: !!step.wide, up: !!step.reverse })
            if (k != null) { held.set(p.id, k); gone.spawn(p.id, e.rep.idx) }
          }
          if (tr) for (const d of tr.decoys(e.rep.idx)) { // чужие пилюли рядом с верной: те же скорость и подпись-перевод, сдвиг по высоте d.dy % (по семени)
            const atMs = performance.now() - t0 - e.pills[0].spawnAt + shiftMs(d.dy, e.rep.speed, SPEED)
            const k = pool.take(d.lane, { atMs, speed: e.rep.speed, cap: d.cap, edge: step.edge, quiet: step.quiet, up: !!step.reverse })
            if (k != null) decoys.push({ k, lane: d.lane, speed: e.rep.speed, born: performance.now() - atMs, end: performance.now() + ((EXIT_Y - ENTER_Y) / (SPEED * e.rep.speed)) * 1000 - atMs, hit: false, pass: !!d.pass })
          }
        } else if (e.type === 'piece-ok') lockPiece(e.pill) // слова куска произнесены — он зеленеет сразу (его заливку доведёт движок, щелчок и нота придут событиями snap / win)
        else if (e.type === 'claim') {
          e.rep.pills.forEach(lockPiece) // остальные куски (защёлкнутые раньше уже зелёные)
          light(claimedReps++)
          fxRef.current?.claim?.(e) // слово принято (раньше щелчка заливки): «Гонка» говорит мини-реплику успеха, пока следующая пилюля ждёт
        } else if (e.type === 'snap') { const k = held.get(e.pill.id); if (k != null) { pool.paintFill(k, 1); snapPill(pool.el(k), e.pill.lane, { full: e.full, simple: riseSimple(e.rep.share, isWeakDevice()), rect: e.rect }) } } // отклик — в кадре, где заливка принятого куска дошла до 100 % (LOCK_MS после принятия); вспышка и искры — один раз на повтор (у последнего защёлкнутого куска), остальные куски только хлопают
        else if (e.type === 'win') { gate.mute(performance.now()); const k = held.get(e.pill.id); frameAfter(() => pool.flashLane(e.pill.lane), 1); const simple = riseSimple(e.rep.share, isWeakDevice()); const xpOk = fxRef.current?.win?.(e.order, e.rect ?? null, { last: e.last, count: e.rep.pills.length, idx: e.rep.idx, share: e.rep.share, simple }); const a = k != null ? pool.rise(k, { xp: xpOk === true, simple }) : null; if (a) { held.delete(e.pill.id); gone.rose(e.pill.id, e.rep.idx, a, e.last !== false) } } // нота-награда: микрофон слышит динамик — голосом это не считаем. last / count: XP одна цифра на повтор (когда принят последний кусок). Залитая пилюля улетает вверх (pool.rise, wordLaneRise.js) и возвращается в пул сама, по окончании взлёта: из рук движка её отпускаем (иначе уход «за нижний край» вернул бы её в пул посреди взлёта); конвейер о ней не знает — ни fly, ни lock, спавн следующего повтора она не держит
        else if (e.type === 'fail') { if (e.rep.pass) passPop({ e, pool, held, gone, decoys }); if (!step.quiet) e.pills.forEach(p => { const k = held.get(p.id); if (k != null) { pool.attr(k, 'data-fail'); pool.hint(k, '0', null); if (e.rep.reveal) { pool.cap(k, e.rep.reveal); pool.attr(k, 'data-reveal'); held.delete(p.id); gone.lingered(p.id, e.rep.idx, pool.linger(k)) } } }); fxRef.current?.fail?.(e) } // reveal: «Гонка с Питом» — на упущенной пилюле проявляется английское слово
        else if (e.type === 'miss') {
          const k = e.rep ? held.get(e.rep.pills.find(p => p.state === 'fly')?.id) : null // красная вспышка — на первом куске, который ещё не принят (принятые остаются зелёными)
          if (k != null) missPill(pool.el(k))
          if (e.rep && !step.quiet) ghostUntil.set(e.rep.idx, performance.now() + GHOST_MS) // сказано не то — показываем «тень» слова: как оно звучит и сколько длится
          fxRef.current?.miss?.(e)
        }
        else if (e.type === 'pre') fxRef.current?.pre?.(dodger ? { ...e, wait: dodger.left } : e) // «Разгон»: Пит говорит перевод перед выездом пилюли (useRaceActs.pre); wait — сколько он ещё ныряет к её дорожке
        else if (e.type === 'done') fxRef.current?.finished?.(e.locked)
      }
      const tick = now => {
        const t = now - t0, dtMs = now - lastNow
        const seq = liveRef.current.seq
        const sig = liveRef.current.signal?.() ?? {}
        const confirmed = Date.now() - (sig.heardAt ?? 0) < CONFIRM_MS // распознаватель недавно что-то услышал: речь настоящая, а не шум или эхо
        const pitMs = fxRef.current?.pitLeft?.() ?? 0, hold = pitMs > 0 // репетиция: Пит ещё говорит (реплика + пауза ≈ 40 кадров) — новая пилюля не выезжает; «Гонка»: перевод уже говорят — выезд за время пути до конца речи (pitMs)
        if (pitMs > 0) gate.mute(now, PIT_ECHO_MS) // v3.3.216: Пит говорит — его голос из динамика микрофон слышит (на громкой игре громче): ворота закрыты, пока он говорит и ещё PIT_ECHO_MS после, иначе эхо наливало пилюлю на 20 % в тишине
        level = gate.step(raw, now, now - lastNow).level; lastNow = now
        const heardT = sig.heardAt ? t - (Date.now() - sig.heardAt) : -Infinity // когда распознаватель что-то услышал — на шкале ступени («аванс» заливки по первому черновику)
        if (intro && (sig.pass ?? 0) !== intro.seen) { if (sig.pass > intro.seen) { const r = g.reps.filter(isClaimable)[0] ?? g.reps.find(x => x.state === 'fly'); if (r) r.pass = true } intro.seen = sig.pass ?? 0 } // знакомство: ученик сказал «не знаю»
        let evs = stepStudent(g, t, { level, seq, misses: liveRef.current.misses, confirmed, tail: sig.tail ?? null, hold, pitMs, heardT, pend: !!intro && !!liveRef.current.awaiting?.() })
        if (intro?.stop.feed(evs)) { g.reps.forEach(r => { if (r.state === 'todo') r.state = 'lost' }); evs = evs.filter(e => e.type !== 'pre') } // знакомство: ранняя остановка — оставшиеся слова не выезжают (pitrace/intro/introStop.js)
        for (const e of evs) if (e.type === 'snap' && !riseSimple(e.rep.share, isWeakDevice())) { const k = held.get(e.pill.id); if (k != null) e.rect = pool.el(k).getBoundingClientRect() } // рамка принятой пилюли (откуда бьёт запасной залп щелчка; у простого улёта и у win рамка не нужна — XP её не читает: v3.3.392 убрал вынужденный пересчёт раскладки ≈ 2,5 мс в кадре ответа при CPU 4×) — ДО записей этого кадра: после щелчка и вспышек чтение рамки заставляло браузер пересчитывать стили и раскладку посреди кадра ответа
        for (const e of evs) handle(e)
        if (level > 0) lastVoiceAt = now
        for (const q of g.pills) if (q.state === 'fly' && q.p >= 0.15 && level === 0 && !confirmed && now - lastVoiceAt > 2000 && !unexplained.has(q.id)) { unexplained.add(q.id); pLog(`[fill] ⚠ пилюля ${q.id} налита на ${Math.round(q.p * 100)} % без голоса и без подтверждения распознавателя: raw ${raw.toFixed(3)}, ворота пол ${gate.floor().toFixed(3)}, y ${Math.round(q.y)} %, Пит ${Math.round(pitMs)} мс`) } // журнал для разбора «заливается сама в тишине»: что именно сдвинуло заливку
        dodger?.step(g.pills, t, evs)
        const now2 = performance.now()
        const byId = held.size ? new Map(g.pills.map(x => [x.id, x])) : null // одна карта на кадр вместо поиска по массиву на каждую пилюлю
        for (const [id, k] of held) {
          const p = byId.get(id)
          if (!p) { pool.give(k); held.delete(id); view.forget(id); gone.below(id); continue }   // ушла за нижний край
          pool.paintFill(k, view.step(id, p.p, dtMs, finOf(p))) // принятая пилюля: доезд до 100 % за LOCK_MS, щелчок — в кадре доезда
          // «Тень» слова — только после неверно сказанного (и ненадолго): пока ученик говорит верно или молчит, внутри пилюли ничего лишнего
          pool.hint(k, now2 < (ghostUntil.get(p.rep) ?? 0) && p.state === 'fly' && g.reps[p.rep].state === 'fly' ? '0.6' : '0', null)
        }
        for (let j = decoys.length - 1; j >= 0; j--) if (now2 > decoys[j].end) { pool.give(decoys[j].k); decoys.splice(j, 1) } // чужая пилюля ушла за нижний край — в пул
        fxRef.current?.hear?.(level) // уровень микрофона (голос игрока): только выглядывание головы, рот Пита от него не двигается (wordLaneCatVoice.hear)
        raf = frameTick(tick)
      }
      raf = frameTick(tick)
      return () => { // «Гонка»: ступень кончилась (done) — едущие пилюли (чужие пилюли последнего слова и т. п.) доезжают до края, а не исчезают (wordLaneCoast.js); пауза и перезапуск — убираются сразу
        frameCancel(raf); off?.(); dodger?.stop()
        if (g.finished && root.closest?.('[data-race]')) { const n = pool.coast(k => pLog(`[conveyor] доехала «${pool.el(k)?.getAttribute('data-cap') ?? '?'}»`)).length; if (n) pLog(`[conveyor] ступень кончилась: доезжают ${n} пилюль`) }
        pool.giveAll(); setApi(sceneApi, null)
      }
    }

    // ---------- порядок ----------
    if (kind === 'order') {
      setDots(0)
      const run = runOrderScene({ pool, scene, fxRef })
      setApi(sceneApi, run.api)
      return () => { run.stop(); setApi(sceneApi, null); pool.giveAll() }
    }

    // ---------- зеркало (сравнение на дорожках) ----------
    if (kind === 'mirror') {
      setDots(0)
      const run = runMirrorScene({ pool, scene })
      setApi(sceneApi, run.api)
      return () => { run.stop(); setApi(sceneApi, null); pool.giveAll() }
    }
    return undefined
  }, [scene, levels, rootRef, sceneApi])
}
