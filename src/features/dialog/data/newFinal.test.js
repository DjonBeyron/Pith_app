// Пробный финал «другой заказ, собеседник Пит», место — кафе: ни в чате, ни в кнопках, ни в разборе нет слов «пицца» и «Мия», если автор их не писал; реестры и линтер
import { describe, it, expect } from 'vitest'
import { introMessages, outroMessages, goMessage, goLabel, departLabel, chatVoiceLines, backMessage, outroText, OUTRO_TEXT } from '../ui/dialogChatText.js'
import { lessonText, npcNames, pickupOf } from '../data/dialogNames.js'
import { buildStats } from '../ui/dialogStats.js'
import { starsInfo } from '../engine/dialogStars.js'
import { pizzaReady } from '../ui/pizzaReady.js'
import { collectVoiceLines, voiceDialog, voiceStats, withVoice } from '../dialogVoice.js'
import { lintPlace } from '../engine/dialogLintPlace.js'
import { visitDialog } from '../revisit/dialogRevisit.js'
import { makeNote, buildFinalNotes } from '../review/finalNotes.js'

const line = (text, ru) => [{ text, ru }]
const turn = (id, extra = {}) => ({ id, label: id, role: 'choice', visual: { kind: 'cups', items: ['tea'] }, ask: line('Tea?', 'Чай?'), intents: [{ id: 'tea', say: 'tea', react: line('Sure.', 'Конечно.') }], ...extra })
const D = {
  format: 'pit-dialog', v: 1, id: 'cafe-tea', title: 'Чайная', scene: { place: 'cafe', npc: 'pit', coach: 'pit', pickup: 'none', brief: { ru: 'Закажи чай', steps: [{ ru: 'Заказать чай', got: ['tea'] }] } },
  texts: { hello: ['почти всё пройдено', 'давай закажем чай'] }, target: { phrase: 'tea please', ru: 'чай' }, start: 'a', turns: [turn('a', { role: 'close' })],
  wish: { intents: ['tea'] }, revisit: { brief: { ru: 'Ещё чай' }, turns: [turn('b', { role: 'close' })] },
}

function allTexts(d) {
  const out = [goLabel(d), departLabel(d), JSON.stringify(goMessage(d)), ...chatVoiceLines(d), backMessage(d).text, ...Object.values(lessonText(d)), JSON.stringify(introMessages(d, { ticket: true })), ...Object.keys(OUTRO_TEXT).map(k => outroText(d, k, { сколько: 'раз', услышано: 'x', 'не хватило': '', где: 'тут', слово: 'a', фраза: 'b' }))]
  for (const got of [[], ['tea']]) for (const done of [true, false]) {
    const summary = { got, stars: starsInfo({ done, got }, d), lights: { used: 0 }, targetHits: [], assisted: [], omitted: [] }
    out.push(JSON.stringify(outroMessages({ stats: buildStats([], summary, d), summary, dialog: d })))
  }
  out.push(JSON.stringify(buildFinalNotes({ dialog: d, notes: [makeNote({ ref: 'ask:a', turn: 'a', who: 'mia', kind: 'ask' }, '', 'x')] }).notes))
  return out.join('\n')
}

describe('пробный финал: чай, собеседник Пит', () => {
  it('нигде нет пиццы и Мии; визиты 2 и 3 тоже', () => {
    for (const d of [D, visitDialog(D, 2), visitDialog(D, 3)]) expect(allTexts(d)).not.toMatch(/пицц|pizza|Мия|Мии|Мию|Мией|Микафе|mikafe/i)
  })
  it('о себе Пит пишет «ко мне», в кнопке ученика — «К Питу»', () => {
    expect(lessonText(D).paused).toMatch(/пойти ко мне/)
    expect(lessonText(D).resumeCafe).toBe('К Питу в кафе')
    expect(introMessages(visitDialog(D, 2))[0].text).toMatch(/^я снова жду тебя в кафе/)
    expect(npcNames(D).dat).toBe('Питу')
  })
  it('свои формы из scene.names главнее реестра', () => {
    const d = { ...D, scene: { ...D.scene, names: { npc: { to: 'к бариста' }, place: { to: 'в чайную' } } } }
    expect(lessonText(d).resumeCafe).toBe('К бариста в чайную')
  })
  it('без предмета коробки нет даже после прощания', () => {
    expect(pickupOf(D)).toBe('none')
    expect(pizzaReady(D, true, true)).toBe(false)
  })
  it('реплики собеседника озвучиваются голосом Пита; старый файл голоса Мии не играет', async () => {
    const calls = []
    const lines = collectVoiceLines(D).filter(l => l.who === 'mia')
    const old = { [lines[0].key]: { url: 'mia.mp3', who: 'mia' } }
    expect(voiceStats(D, old).mia.done).toBe(0)
    expect(withVoice({ text: lines[0].text }, old, 'pit').audio).toBeUndefined()
    expect(withVoice({ text: lines[0].text }, old, 'mia').audio).toBe('mia.mp3')
    globalThis.URL.createObjectURL ??= () => 'blob:x'
    const r = await voiceDialog({ dialog: D, voice: old, keys: [lines[0].key], speak: async (...a) => { calls.push(a.length); return { file: new Blob(['x']), wordTimings: [] } }, upload: async () => 'pit.mp3', probe: async () => 1 })
    expect(calls).toEqual([1]) // без «голоса Мии» вторым параметром
    expect(r.voice[lines[0].key]).toMatchObject({ url: 'pit.mp3', npc: 'pit' })
  })
  it('линтер: чисто; неизвестные место / собеседник / предмет, пустая форма, нет вступления — ошибки', () => {
    expect(lintPlace(D)).toEqual([])
    const bad = lintPlace({ ...D, texts: {}, scene: { ...D.scene, place: 'moon', npc: 'bob', pickup: 'car', names: { npc: { to: ' ' } } } })
    expect(bad.map(p => p.path)).toEqual(['scene.place', 'scene.npc', 'scene.pickup', 'scene.names.npc.to', 'texts.hello'])
    expect(lintPlace({ ...D, scene: { ...D.scene, brief: { ru: 'x', steps: [{ ru: 'Забрать', take: true }] } } }).map(p => p.path)).toEqual(['scene.brief.steps'])
  })
})
