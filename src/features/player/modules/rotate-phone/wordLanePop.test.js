import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { popFrames, popParts, popBurst, POP_PARTS, POP_OUT_MS, POP_BURST_MS, POP_REACH_PX } from './wordLanePop.js'
import { passPop, POP_NEXT_MS } from './wordLanePassPop.js'

// «Не знаю» в игре-знакомстве: пилюля лопается (владелец, журнал v3.3.621). Только transform / scale / translate / opacity, узлов — считанные.
const read = rel => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')
const fakeDoc = () => {
  const mk = () => ({ style: {}, kids: [], anims: [], className: '', appendChild(c) { this.kids.push(c) }, animate(f, o) { const a = { f, o, finished: new Promise(() => {}) }; this.anims.push(a); return a }, remove() { this.removed = true } })
  const doc = { createElement: mk }
  const host = mk(); host.ownerDocument = doc
  return host
}
const rect = { left: 100, top: 300, width: 60, height: 120 }

describe('лопание пилюли: кадры', () => {
  it('пилюля стоит на месте, раздувается и гаснет за ≈ 340 мс; анимируются только translate / scale / opacity', () => {
    const f = popFrames(50)
    expect(f[0].translate).toBe(f.at(-1).translate) // не едет
    expect(f[0].scale).toBeUndefined()              // старт — «из-под анимации» (масштаб полёта)
    expect(Math.max(...f.map(x => x.scale ?? 1))).toBeGreaterThan(1.2); expect(f.at(-1).opacity).toBe(0)
    for (const k of f.flatMap(Object.keys)) expect(['offset', 'translate', 'scale', 'opacity']).toContain(k)
    expect(POP_OUT_MS).toBeGreaterThanOrEqual(300); expect(POP_OUT_MS).toBeLessThanOrEqual(400)
  })
  it('спокойный вариант (слабое устройство, «меньше движения»): только гаснет, масштаба нет', () => {
    const f = popFrames(50, true)
    expect(f).toHaveLength(2); expect(f.some(x => 'scale' in x)).toBe(false); expect(f[1].opacity).toBe(0)
  })
  it('залп: 7 капель от краёв пилюли наружу, не дальше POP_REACH_PX', () => {
    const p = popParts(60, 120)
    expect(p).toHaveLength(POP_PARTS); expect(POP_PARTS).toBeGreaterThanOrEqual(6); expect(POP_PARTS).toBeLessThanOrEqual(8)
    for (const d of p) { expect(Math.hypot(d.dx, d.dy)).toBeLessThanOrEqual(POP_REACH_PX + 0.1); expect(d.x * d.dx + d.y * d.dy).toBeGreaterThan(0) } // летят наружу
  })
  it('узел залпа: кольцо + капли (≤ 10 узлов), только transform и opacity; в спокойном режиме залпа нет', () => {
    const host = fakeDoc(), box = popBurst(rect, '#b6fe3b', { host, calm: false })
    expect(host.kids).toEqual([box]); expect(box.kids).toHaveLength(1 + POP_PARTS); expect(1 + box.kids.length).toBeLessThanOrEqual(10)
    for (const k of box.kids) for (const a of k.anims) { expect(a.o.duration).toBe(POP_BURST_MS); for (const fr of a.f) for (const key of Object.keys(fr)) expect(['opacity', 'transform', 'offset']).toContain(key) }
    expect(box.style.cssText).toContain('pointer-events:none')
    const calm = fakeDoc(); expect(popBurst(rect, '#fff', { host: calm, calm: true })).toBeNull(); expect(calm.kids).toHaveLength(0)
  })
})

describe('«не знаю»: что лопается', () => {
  const rig = ({ decoys = [], calm = false, heldWord = true } = {}) => {
    const pops = [], bursts = [], sounds = [], ling = []
    const pool = { pop: (k, o) => { pops.push({ k, ...o }); return { finished: Promise.resolve() } }, el: k => ({ getBoundingClientRect: () => ({ ...rect, k }) }) }
    const held = new Map(heldWord ? [[7, 3]] : [])
    const e = { rep: { idx: 0, pass: true }, pills: [{ id: 7, lane: 1 }] }
    const out = passPop({ e, pool, held, gone: { lingered: (id, idx) => ling.push([id, idx]) }, decoys }, { burst: (r, c) => bursts.push({ r, c }), calm, sound: () => sounds.push(1) })
    return { pops, bursts, sounds, ling, held, e, decoys, out }
  }
  it('голосом: лопается пилюля слова — сразу, с залпом и тихим звуком; движок её отпускает', () => {
    const r = rig()
    expect(r.pops).toEqual([{ k: 3, simple: false, delay: 0 }]); expect(r.bursts).toHaveLength(1); expect(r.bursts[0].r.k).toBe(3); expect(r.sounds).toHaveLength(1)
    expect(r.held.size).toBe(0); expect(r.ling).toEqual([[7, 0]]); expect(r.e.pills[0].gone).toBe(true)
  })
  it('пальцами: лопаются все три — первой та, по которой тапнули («не знаю», с залпом), две другие следом без залпа', () => {
    const decoys = [{ k: 4, lane: 0 }, { k: 5, lane: 2, pass: true, tapped: true }]
    const r = rig({ decoys })
    expect(r.pops).toEqual([{ k: 3, simple: false, delay: POP_NEXT_MS }, { k: 4, simple: false, delay: POP_NEXT_MS }, { k: 5, simple: false, delay: 0 }])
    expect(r.bursts).toHaveLength(1); expect(r.bursts[0].r.k).toBe(5); expect(decoys).toHaveLength(0) // лопнувшие вернутся в пул сами
  })
  it('слабое устройство / «меньше движения»: пилюли просто гаснут, залпа нет, рамка не читается', () => {
    const r = rig({ calm: true })
    expect(r.pops[0].simple).toBe(true); expect(r.bursts).toHaveLength(0); expect(r.out.burst).toBe(false)
  })
  it('пилюли слова уже нет на экране — ничего не падает, звук есть', () => {
    const r = rig({ heldWord: false })
    expect(r.pops).toHaveLength(0); expect(r.bursts).toHaveLength(0); expect(r.sounds).toHaveLength(1)
  })
  it('страж: движок зовёт лопание только у ответа «не знаю» (rep.pass — бывает лишь в знакомстве), своего цикла кадров у эффекта нет', () => {
    expect(read('./useWordLanePills.js')).toContain("if (e.rep.pass) passPop({ e, pool, held, gone, decoys })")
    for (const f of ['./wordLanePop.js', './wordLanePassPop.js']) expect(read(f)).not.toMatch(/requestAnimationFrame\(|setInterval\(/)
  })
})
