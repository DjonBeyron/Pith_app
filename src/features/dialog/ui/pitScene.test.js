import { describe, it, expect } from 'vitest'
import { pitCircleData, warmPitCircle, warmCircleEnv } from './pitScene.js'
import { resolveSceneNode } from '../../scene/v2/sceneNode.js'
import { planSceneDurations } from '../../player/modules/scene/sceneProgressPlan.js'

const words = [{ word: 'привет', start: 0.2, end: 1.1 }]

describe('кружок Пита в чате финала', () => {
  it('длина файла из карты озвучки доходит до плана кольца (а не конец последнего слова), сцена проходит проверку', () => {
    const data = pitCircleData([{ text: 'привет', audio: 'https://pub-stand.r2.dev/a.mp3', words, duration: 1.84 }, { text: 'пока', audio: 'https://pub-stand.r2.dev/b.mp3', duration: 0.9 }, { text: 'без озвучки' }])
    const r = resolveSceneNode(data, { fill: false })
    expect(r.scene).toBeTruthy()
    expect(planSceneDurations(r.scene).durations.slice(0, 2)).toEqual([1840, 900])
    expect(r.scene.timeline[2].audioMeta).toBeUndefined()
  })

  it('непрогретые файлы кружка ставятся в кэш сцен: первой качается первая реплика; прогретые и без озвучки — нет', () => {
    const asked = []
    const cache = { prefetch: u => { asked.unshift(u); return true } } // prefetch кладёт в голову очереди
    const n = warmPitCircle([{ audio: 'u1' }, { audio: 'u2' }, { text: 'нет файла' }, { audio: 'u3' }], u => (u === 'u2' ? 'blob:2' : null), { cache, allowed: () => true })
    expect(n).toBe(2)
    expect(asked).toEqual(['u1', 'u3'])
    expect(warmPitCircle([{ audio: 'u1' }], null, { cache, allowed: () => false })).toBe(0)
  })
  it('огибающая файлов кружка заказывается заранее и вне очереди: из blob прогрева / кэша сцен, иначе по ссылке; готовая, склейка и запрет докачки без blob — нет', async () => {
    const asked = [], loaded = []
    const request = (keys, bytes, o) => { asked.push({ keys, urgent: o.urgent }); bytes() }
    const deps = { cache: { resolve: u => (u === 'https://x/c.mp3' ? 'blob:cache' : null) }, envOf: u => (u === 'https://x/ready.mp3' ? {} : null), request, load: u => { loaded.push(u); return Promise.resolve(new ArrayBuffer(4)) } }
    const lines = [{ audio: 'https://x/a.mp3' }, { audio: 'https://x/b.mp3' }, { audio: 'https://x/c.mp3' }, { audio: 'https://x/ready.mp3' }, { audio: 'https://x/a.mp3#join-2-zz' }, { text: 'без файла' }]
    expect(warmCircleEnv(lines, u => (u === 'https://x/a.mp3' ? 'blob:warm' : null), { ...deps, allowed: () => true })).toBe(3)
    expect(asked).toEqual([{ keys: ['https://x/a.mp3', 'blob:warm'], urgent: true }, { keys: ['https://x/b.mp3'], urgent: true }, { keys: ['https://x/c.mp3', 'blob:cache'], urgent: true }])
    expect(loaded).toEqual(['blob:warm', 'https://x/b.mp3', 'blob:cache'])
    expect(warmCircleEnv([{ audio: 'https://x/b.mp3' }], null, { ...deps, allowed: () => false })).toBe(0)
  })
})
