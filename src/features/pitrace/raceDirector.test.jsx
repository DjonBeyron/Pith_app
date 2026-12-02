import { SOFT_IDS } from './raceSoft.js'
import * as softMod from './raceSoftWait.js'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { useRaceActs } from './useRaceActs.js'
import { buildRaceStages } from './raceStages.js'
import { fixturePlan } from '../rehearsal/rehearsalFixtures.js'
import { normalizePlan } from '../rehearsal/rehearsalPlan.js'
import { normalizeLines } from '../player/modules/rotate-phone/wordLaneCatLines.js'
import { hasIntroLine, neededTexts, firstLines } from '../rehearsal/rehearsalPrepare.js'
import { raceFirstLines } from './raceTexts.js'
import { buildRaceActs } from './raceRecipe.js'
import { nextPlan, readRehearsalCfg } from '../rehearsal/rehearsalCfg.js'

const read = rel => readFileSync(new URL(rel, import.meta.url), 'utf8')
afterEach(() => vi.useRealTimers())
const racePlan = (extra = {}) => normalizePlan({ ...fixturePlan('three'), game: 'race', ...extra })

// Директор гонки без React-рантайма (эффекты на сервере не идут): функции, которые директор игры зовёт в обработчиках
function probe(stageSid, over = {}, plan = racePlan()) {
  const out = {}
  const stages = buildRaceStages({ plan, rate: 1, lib: () => null }).stages
  const sayLine = vi.fn(), sayText = vi.fn(), sayLineLater = vi.fn(), praiseTakeoff = vi.fn()
  const stageObj = stages.find(s => s.sid === stageSid)
  function P() {
    Object.assign(out, useRaceActs({ plan, stages, stage: 'run', at: 0, stageObj, setS() {}, sayLine, sayLineLater, sayText, cat: { busyLeft: () => 0, praiseTakeoff }, lines: normalizeLines(null), rate: 1, listenerRef: { current: null }, ...over }))
    return null
  }
  renderToStaticMarkup(createElement(P))
  return { rh: out, stages, sayLine, sayText, sayLineLater, praiseTakeoff }
}

describe('useRaceActs: директор гонки поверх директора репетиции', () => {
  it('без плана гонки возвращает то же, что useRehearsalActs: нет rh.race, обычные failLine / rec', () => {
    const plan = normalizePlan(fixturePlan('three'))
    const out = {}
    const stages = []
    function P() { Object.assign(out, useRaceActs({ plan, stages, stage: 'run', at: 0, stageObj: null, setS() {}, sayLine() {}, sayText() {}, cat: { busyLeft: () => 0 }, lines: null, rate: 1, listenerRef: { current: null } })); return null }
    renderToStaticMarkup(createElement(P))
    expect(out.race).toBeUndefined(); expect(out.on).toBe(true); expect(out.failLine({ act: 'build' })).toBeNull()
  })
  it('разгон: на принятии слова Пит говорит мини-реплику успеха по плану (первое слово и далее раз в 3–4), «ну, погнали» и «огонь» не звучат', () => {
    vi.useFakeTimers()
    const { rh, sayLine, sayLineLater, stages } = probe('sprint')
    const st = stages.find(s => s.sid === 'sprint')
    for (let i = 0; i < st.words.length; i++) { rh.claim({ idx: i }); rh.rec('win', { idx: i, last: true }); vi.advanceTimersByTime(600) } // зачёт → взлёт → через 500 мс секвенсор речи говорит похвалу
    expect(sayLine.mock.calls.map(c => c[0])).toEqual(st.good.map(g => g.id)) // похвала идёт только через секвенсор (задержка от взлёта), не сразу, и не через sayLineLater
    expect(sayLineLater).not.toHaveBeenCalled()
    expect(sayLine.mock.calls.length).toBeGreaterThanOrEqual(2)
    expect(sayLine.mock.calls.map(c => c[0]).some(x => /streak|fire/.test(x))).toBe(false) // победа слов серию голосом не объявляет
  })
  it('разгон: после прохода с двумя слабыми словами директор идёт на церемонию Мии (слова вписаны), без ошибок — на разворот в реверс; дополнительного круга от Пита нет', () => {
    const { rh, stages } = probe('sprint')
    const i1 = stages.findIndex(s => s.sid === 'sprint')
    for (let i = 0; i < stages[i1].words.length; i++) rh.rec('win', { idx: i })
    const clean = rh.nextIdx(i1 + 1)
    expect(stages[clean].act).toBe('catch'); expect(stages[clean].sid).toBe('catch-rev') // ошибок не было — разворот в реверс (проход B)
    const bad = probe('sprint')
    bad.rh.rec('fail', { idx: 0 }); bad.rh.rec('fail', { idx: 1 })
    const go = bad.rh.nextIdx(i1 + 1)
    expect(bad.stages[go].sid).toBe('sprint3-intro-ann') // эпизод «Мия»: плашка «Допрос у Мии», церемония Мии, её круг
    expect(bad.stages[go + 1].sid).toBe('sprint3-ann'); expect(bad.stages[go + 2].sid).toBe('sprint3'); expect(bad.stages[go + 2].words.length).toBeGreaterThanOrEqual(2)
    expect(bad.stages[go + 2].words.some(w => w.text === bad.stages[i1].words[0].text)).toBe(true)
  })
  it('разгон: эпизод «Мия» выключен (pithy_race_mia_v1 = 0) — после ошибок идёт разворот в реверс, как без ошибок (дополнительного круга нет)', () => {
    vi.stubGlobal('localStorage', { getItem: k => (k === 'pithy_race_mia_v1' ? '0' : null) })
    try {
      const { rh, stages } = probe('sprint'), i1 = stages.findIndex(s => s.sid === 'sprint')
      rh.rec('fail', { idx: 0 }); rh.rec('fail', { idx: 1 })
      expect(stages[rh.nextIdx(i1 + 1)].sid).toBe('catch-rev')
    } finally { vi.unstubAllGlobals() }
  })
  it('на «не успел» директор игры реплик не говорит (failLine пуст): «ой, соскользнул» «Вершины» и «мимо» слуха говорит редюсер', () => {
    const { rh, stages } = probe('sprint')
    for (const sid of ['sprint', 'descent-s', 'climb-1']) expect(rh.failLine(stages.find(s => s.sid === sid))).toBe('')
  })
  it('слушай и лови: принятие слова пишет время ответа и говорит мини-реплику успеха; «не успел» и промах реплик не вызывают (редюсер молчит)', () => {
    vi.useFakeTimers()
    const { rh, sayLine, stages } = probe('catch')
    const st = stages.find(s => s.sid === 'catch'), i = st.words.findIndex(w => !w.trap)
    rh.claim({ idx: i }, 1500); rh.rec('win', { idx: i, last: true }); vi.advanceTimersByTime(600)
    expect(sayLine.mock.calls.map(c => c[0])).toEqual([st.good[0].id])
    const t = probe('catch'); t.rh.rec('miss', { idx: i }); expect(t.sayLine).not.toHaveBeenCalled() // промах при живой пилюле — не слабое слово: Пит не говорит под руку
    const tr = probe('catch'), trap = st.words.findIndex(w => w.trap); if (trap >= 0) { tr.rh.rec('fail', { idx: trap }); expect(tr.sayLine).not.toHaveBeenCalled() } // ловушка пропущена верно — слабым не считается
    const w = probe('catch'); w.rh.rec('fail', { idx: i }); expect(w.sayLine.mock.calls.map(c => c[0]).filter(id => SOFT_IDS.includes(id))).toHaveLength(0) // «не успел»: реплика НЕ в событии слабого слова — пилюля ещё уходит (владелец 2026-11-27)
    vi.advanceTimersByTime(1500); w.rh.gone({ idx: i, why: 'fail', out: 0 }); expect(w.sayLine.mock.calls.map(c => c[0]).filter(id => SOFT_IDS.includes(id))).toHaveLength(1) // …а когда ушла полностью (raceSoftWait.js)
  })
  it('перед выездом пилюли Пит говорит: в разгоне — русский перевод (ru), в «Слушай и лови» — английское слово (hold: Пит занят); без озвучки — молча', () => {
    const sp = probe('sprint'); sp.rh.pre({ cap: 'learn', say: 'учиться' }) // тап: на пилюле английское слово, а говорит Пит перевод (rep.say)
    expect(sp.sayText).toHaveBeenCalledWith('учиться', expect.objectContaining({ ru: true, onSay: expect.any(Function), onEnd: expect.any(Function) })) // onSay / onEnd — секвенсор речи
    const ct = probe('catch'); ct.rh.pre({ cap: 'учиться', say: 'learn' })
    expect(ct.sayText).toHaveBeenCalledWith('learn', expect.objectContaining({ hold: true }))
    const none = probe('catch'); none.rh.pre({ cap: 'x' }); expect(none.sayText).not.toHaveBeenCalled()
  })
  it('слушай и лови: после прохода с ошибками директор идёт на церемонию Мии (catch3-ann, слова вписаны), без ошибок — мимо него; ловушка, на которую не поддался, ошибкой не считается', () => {
    const { rh, stages } = probe('catch')
    const i1 = stages.findIndex(s => s.sid === 'catch'), st = stages[i1]
    st.words.forEach((w, i) => rh.rec(w.trap ? 'fail' : 'win', { idx: i })) // верные пилюли — слово сказано, ловушки уехали («не успел» = пропущена) — всё верно
    expect(stages[rh.nextIdx(i1 + 1)].act).toBe('phrases') // ошибок не было — второго круга нет, дальше этап «Фразы»
    const bad = probe('catch'); bad.rh.rec('miss', { idx: st.words.findIndex(w => w.trap), believed: true })
    const go = bad.rh.nextIdx(i1 + 1)
    expect(bad.stages[go].sid).toBe('catch3-intro-ann'); expect(bad.stages[go + 2].sid).toBe('catch3'); expect(bad.stages[go + 2].words.length).toBeGreaterThanOrEqual(2)
  })
  it('вершина: nextIdx идёт на ступень k + 1 после попадания, остаётся после промаха на первой ступени; «ой, соскользнул» на промахе, а на 2-м промахе ступени Пит говорит слово голосом вместо него', () => {
    const win = probe('climb-1'); win.rh.rec('win')
    expect(win.stages[win.rh.nextIdx(win.stages.findIndex(s => s.sid === 'climb-1') + 1)].sid).toBe('climb-2')
    const p = probe('climb-2'); const i2 = p.stages.findIndex(s => s.sid === 'climb-2')
    p.rh.rec('fail') // стоим на земле: цель — ступень 1 (директор не видел win), ступень не растёт
    expect(p.stages[p.rh.nextIdx(i2 + 1)].sid).toBe('climb-1')
    const h = probe('climb-1')
    h.rh.rec('fail'); expect(h.sayText).not.toHaveBeenCalled(); expect(h.sayLine.mock.calls.map(c => c[0])).toEqual(['race_climb_slip'])
    h.rh.rec('fail'); expect(h.sayText).toHaveBeenCalledWith("I'm") // подсказка: новое слово ступени голосом
    expect(h.sayLine.mock.calls.map(c => c[0])).toEqual(['race_climb_slip']) // на подсказке соскальзывание без реплики: говорит слово
  })
  it('вершина: сказал не то (miss) — соскальзывание и директор сам перезапускает стадию ступени (setS на нужный индекс с новой отметкой времени); на «Спуске» и слухе miss ничего не перезапускает', () => {
    const setS = vi.fn()
    const h = probe('climb-2', { setS })
    h.rh.rec('win') // стоим на 1-м острове (директор видит win ступени 1 как событие текущей стадии)
    h.rh.rec('miss')
    expect(h.sayLine.mock.calls.map(c => c[0])).toEqual(['race_climb_slip'])
    expect(setS).toHaveBeenCalledTimes(1)
    const next = setS.mock.calls[0][0]({ idx: 99, at: 0, stage: 'run' })
    expect(next).toMatchObject({ stage: 'run', hint: [], leaving: -1 }); expect(h.stages[next.idx].sid).toMatch(/^climb-\d$/); expect(next.at).toBeGreaterThanOrEqual(0)
    const c = probe('catch', { setS }); c.rh.rec('miss'); expect(setS).toHaveBeenCalledTimes(1)
  })
  it('вершина: ловушка — на промахе директор спрашивает у слушателя, что услышано; двойник слова ступени 4 — «мимо, это двойник» (озвучки нет) вместо «соскользнул», подсказка голосом не нужна; прочее слово — обычный промах', () => {
    const run = heard => {
      const h = probe('climb-4', { listenerRef: { current: { heard: () => heard } }, setS() {} })
      for (let i = 0; i < 3; i++) h.rh.rec('win') // стоим на ступени 3
      h.rh.rec('miss', {})
      return h
    }
    const trap = run('earn')
    expect(trap.sayLine.mock.calls).toEqual([['race_trap_short', { caption: 'это earn, а нужно learn' }]]); expect(trap.sayText).not.toHaveBeenCalled()
    const plain = run('table')
    expect(plain.sayLine.mock.calls.map(c => c[0])).toEqual(['race_climb_slip'])
    expect(read('./useRaceActs.js')).toContain('listenerRef?.current?.heard?.()')
  })
  it('вершина: общий таймер — директор следит за временем (эффект), а по концу ведёт на плашку climb-time; проводка в коде', () => {
    const src = read('./useRaceActs.js')
    expect(src).toContain("apply({ t: 'timeout', stage: running })"); expect(src).toContain('climbStageIdx(stages, box.s.climb)'); expect(src).toContain('leftMs({ t0: clT0, wins: clWins }')
  })
  it('вступление race_start — в полной гонке; у одного раунда его нет; первые реплики, тексты и «Ещё заезд» держат game: race', () => {
    expect(hasIntroLine(racePlan())).toBe(true); expect(hasIntroLine(racePlan({ round: 'catch' }))).toBe(false)
    expect(hasIntroLine(racePlan({ round: 'stages' }))).toBe(true); expect(hasIntroLine(racePlan({ round: 'sprint' }))).toBe(true) // стартовая фраза режима и в «Пинг-понг + финал»
    expect(firstLines(racePlan())).toEqual(['race_start']); expect(firstLines(racePlan({ round: 'stages' }))).toEqual(['race_start']); expect(raceFirstLines(racePlan(), buildRaceActs(racePlan(), true, true).acts, true)).toEqual(['race_start_tap']); expect(firstLines(racePlan({ round: 'climb' }))).toEqual(['race_climb'])
    expect(neededTexts(racePlan())).toEqual(expect.arrayContaining(['learn', 'earn', 'to learn']))
    expect(neededTexts(racePlan()).length).toBeGreaterThan(neededTexts(normalizePlan(fixturePlan('three'))).length) // добор «Разгона»
    const next = nextPlan(racePlan()); expect(next.game).toBe('race'); expect(next.run).toBe(1); expect(next.phrase).not.toBe(racePlan().phrase)
    expect(readRehearsalCfg(racePlan()).title).toBe('Встряхнём память')
    expect(nextPlan(normalizePlan(fixturePlan('three'))).game).toBeUndefined()
  })
  it('проводка: игра зовёт директор гонки, спуск включает setRateBoost 1,1, итог — reportRace; журнал — строки [race]', () => {
    const src = read('./useRaceActs.js')
    expect(src).toContain("setRateBoost(descent ? DESCENT_RATE : 1)"); expect(src).toContain('reportRace({ plan, race: box.s })'); expect(src).toContain("pLog(`[race] ${r.log}`)")
    expect(src).toContain("res.gold ? 'race_done_gold' : 'race_done'")
    expect(read('../rehearsal/useRehearsalActs.js')).toContain("running?.type !== 'summary' || race") // итог гонки не считает директор репетиции
  })
})

describe('мягкие реплики Пита — только после ухода пилюли (владелец 2026-11-27)', () => {
  const soft = c => c.sayLine.mock.calls.map(x => x[0]).filter(id => SOFT_IDS.includes(id))
  const weak = (p, i, claimed = false) => { if (claimed) { p.rh.claim({ idx: i }, 1500, 70, 0.9); p.rh.rec('win', { idx: i, last: true }) } else p.rh.rec('fail', { idx: i }) }
  const idx = p => p.stages.find(s => s.sid === 'catch').words.findIndex(w => !w.trap)
  it('верно на ≥ 80 % пути: в события claim и win реплики нет, после конца улёта (gone) — есть; чужое слово не запускает', () => {
    vi.useFakeTimers(); const p = probe('catch'), i = idx(p); weak(p, i, true)
    expect(soft(p)).toHaveLength(0); vi.advanceTimersByTime(1500); p.rh.gone({ idx: i + 1, why: 'rise', out: 0 }); expect(soft(p)).toHaveLength(0)
    p.rh.gone({ idx: i, why: 'rise', out: 0 }); expect(soft(p)).toHaveLength(1); p.rh.gone({ idx: i, why: 'rise', out: 0 }); expect(soft(p)).toHaveLength(1) // второй раз — тишина
  })
  it('следующая пилюля уже на экране (out > 0) или Пит занят — пропуск, счёт слабых идёт', () => {
    vi.useFakeTimers(); const p = probe('catch'), i = idx(p); weak(p, i); vi.advanceTimersByTime(1500); p.rh.gone({ idx: i, why: 'fail', out: 1 }); expect(soft(p)).toHaveLength(0)
    const q = probe('catch', { cat: { busyLeft: () => 900, praiseTakeoff: vi.fn() } }), j = idx(q); weak(q, j); vi.advanceTimersByTime(1500); q.rh.gone({ idx: j, why: 'fail', out: 0 }); expect(soft(q)).toHaveLength(0)
  })
  it('пауза / смена стадии снимает ожидание: gone после «Продолжить» молчит', () => {
    const { createSoftSay } = softMod, log = vi.fn(), w = createSoftSay({ seed: 's', log }), st = { type: 'student', act: 'catch', sid: 'catch' }
    w.arm(st, 0, 'не успел'); expect(SOFT_IDS).toContain(w.pending()); w.clear('пауза'); expect(w.pending()).toBeNull()
    expect(w.gone(st, { idx: 0, out: 0 }, false)).toBeNull(); expect(log.mock.calls.some(c => /снята: пауза/.test(c[0]))).toBe(true)
    w.arm(st, 1, 'не успел'); expect(w.gone({ ...st, sid: 'other' }, { idx: 1, out: 0 }, false)).toBeNull() // другая стадия
  })
  it('устарело (> SOFT_STALE_MS) — пропуск; в журнале «после ухода пилюли (N мс после claim)»', () => {
    let t = 1000; const { createSoftSay, SOFT_STALE_MS } = softMod, log = vi.fn(), st = { type: 'student', act: 'catch', sid: 'catch' }
    const w = createSoftSay({ seed: 's', log, now: () => t }); w.arm(st, 0, 'верно на 82 % пути'); t += 930
    expect(SOFT_IDS).toContain(w.gone(st, { idx: 0, out: 0 }, false)); expect(log.mock.calls.at(-1)[0]).toMatch(/после ухода пилюли \(930 мс после claim\)/)
    const v = createSoftSay({ seed: 's', log, now: () => t }); v.arm(st, 0, 'x'); t += SOFT_STALE_MS + 1; expect(v.gone(st, { idx: 0, out: 0 }, false)).toBeNull()
  })
})
