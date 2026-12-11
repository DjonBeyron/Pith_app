import { describe, it, expect, vi } from 'vitest'
import { planVoiceAll, runVoicePlan, toSetPatch } from './voicePlan.js'
import { removeOrphan } from './voiceGenerate.js'
import { audioHash, voiceSpec } from '../../../scene/v2/sceneVoice.js'
import { demoOfficeScene } from '../../../scene/v2/demoScenes.js'

const clone = s => JSON.parse(JSON.stringify(s))
const ready = (scene, i, url) => {
  const l = scene.timeline[i]
  l.audioUrl = url
  l.audioMeta = { hash: audioHash(l.text, voiceSpec(scene.characters[l.who])), voiceId: 'v' }
}

describe('planVoiceAll: force («Переозвучить всё заново»)', () => {
  it('без force озвученные пропускаются, с force — в плане ВСЕ реплики, кэш готовых не используется', () => {
    const s = clone(demoOfficeScene)
    ready(s, 0, 'https://r2/0.mp3')
    ready(s, 1, 'https://r2/1.mp3')
    expect(planVoiceAll(s).items.map(x => x.index)).toEqual([2, 3, 4, 5])
    const p = planVoiceAll(s, ['original'], { force: true })
    expect(p.items.map(x => x.index)).toEqual([0, 1, 2, 3, 4, 5])
    expect(p.items.every(x => x.reuseData === null)).toBe(true)
    expect(p.items.find(x => x.index === 0).reuseFrom).toBeNull()
    expect(p.chars).toBe(s.timeline.reduce((n, l) => n + l.text.trim().length, 0))
  })
  it('одинаковые фразы внутри плана генерируются один раз', () => {
    const s = clone(demoOfficeScene)
    s.timeline[1].text = s.timeline[0].text
    s.timeline[1].who = s.timeline[0].who
    ready(s, 0, 'https://r2/0.mp3')
    const p = planVoiceAll(s, ['original'], { force: true })
    expect(p.items.find(x => x.index === 1).reuseFrom).toBe(0)
    expect(p.generate).toBe(5)
  })
  it('части шаблона учитываются: готовые части тоже в плане', () => {
    const s = clone(demoOfficeScene)
    const who = s.timeline[0].who
    const text = 'Can I have {food}, please?'
    s.timeline = [{ who, text, segments: [] }]
    const base = planVoiceAll(s, ['original'], { force: true })
    expect(base.items.length).toBeGreaterThan(0)
    expect(base.items.every(x => x.seg !== undefined)).toBe(true)
  })
})

describe('замена файла при переозвучке', () => {
  it('старый файл удаляется из R2; файл, на который ссылается другая реплика, — нет', async () => {
    const s = clone(demoOfficeScene)
    ready(s, 0, 'https://r2/old0.mp3')
    ready(s, 1, 'https://r2/shared.mp3')
    ready(s, 2, 'https://r2/shared.mp3')
    const remove = vi.fn(async () => {})
    const deps = { remove }
    const tl = s.timeline.map(l => ({ ...l }))
    const plan = planVoiceAll(s, ['original'], { force: true })
    plan.items = plan.items.filter(x => x.index <= 2)
    await runVoicePlan(plan, {
      generate: async item => ({ audioUrl: `https://r2/new${item.index}.mp3` }),
      apply: async (i, patch, set) => {
        const old = tl[i].audioUrl
        tl[i] = { ...tl[i], ...toSetPatch(patch, set) }
        if (old && old !== patch.audioUrl) await removeOrphan(tl, old, i, deps, set)
      },
    })
    const removed = remove.mock.calls.map(c => c[0])
    expect(removed).toContain('https://r2/old0.mp3')
    expect(removed.filter(u => u === 'https://r2/shared.mp3')).toHaveLength(1) // только когда заменили обе ссылки
    expect(removed).toHaveLength(2)
  })
})
