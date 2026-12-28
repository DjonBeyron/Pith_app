// Итоговый тест независимости второго финала: финал B («Завтрак») собран через «Новый финал» и заполнен; рядом живёт A — образец «Микафе». B не получает от A ничего:
// ни текстов, ни коробки, ни ключей хранения, ни права удалять его файлы озвучки. Обратно: образец и старая копия владельца играют как раньше (их тексты сторожит mikafeSnapshot.test.js).
import { describe, it, expect, vi } from 'vitest'
import { introMessages, outroMessages, goMessage, goLabel, departLabel, chatVoiceLines, backMessage, outroText, OUTRO_TEXT, rulesStarsText, askText } from '../ui/dialogChatText.js'
import { lessonText, pickupOf } from './dialogNames.js'
import { buildStats } from '../ui/dialogStats.js'
import { starsInfo } from '../engine/dialogStars.js'
import { briefSteps } from '../engine/dialogBrief.js'
import { pizzaReady } from '../ui/pizzaReady.js'
import { wordTipOf } from '../ui/wordTip.js'
import { validateDialog } from '../engine/dialogModel.js'
import { roundTripProblems } from '../canvas/finalRoundTripCheck.js'
import { patchId } from '../canvas/finalMetaEdit.js'
import { collectVoiceLines, voiceDialog } from '../dialogVoice.js'
import { voiceKeyOf, trashKeyOf } from '../dialogVoiceStore.js'
import { ownUrls, pruneVoice } from '../dialogVoiceInherit.js'
import { purgeVoiceTrash } from '../dialogVoiceTrash.js'
import { foreignVoiceUrls } from '../dialogOthers.js'
import { loadFinalNotes, saveFinalNotes } from '../review/finalNotes.js'
import { migrateDialog } from './migrateDialog.js'
import { isSampleCopy } from './sampleCopy.js'
import { newFinalDialog, copyAsNew, freeId } from './newFinal.js'
import { breakfastFinal } from './breakfastFinal.js'
import { MIKAFE_PARTS as A } from '../engine/mikafeParts.js'

const B = breakfastFinal([A.id])
const GOTS = [[], ['tea'], ['tea', 'nosugar'], ['tea', 'sugar']]

/** Всё, что ученик видит и слышит вокруг сцены: чат до и после, кнопки, задание и его шаги, карточка итога, звёзды, подписи репетиции */
function allTexts(d) {
  const out = [goLabel(d), departLabel(d), JSON.stringify(goMessage(d)), ...chatVoiceLines(d), backMessage(d).text, rulesStarsText(d), askText(d), ...Object.values(lessonText(d)), JSON.stringify(introMessages(d, { ticket: true })), d.scene.brief.ru,
    ...Object.keys(OUTRO_TEXT).map(k => outroText(d, k, { сколько: 'раз', услышано: 'x', 'не хватило': '', где: 'тут', слово: 'a', фраза: 'b' }))]
  for (const got of GOTS) for (const done of [true, false]) {
    const summary = { got, stars: starsInfo({ done, got, sampled: [], assisted: [], targetHits: [] }, d), lights: { used: 0 }, targetHits: [], assisted: [], omitted: [] }
    out.push(JSON.stringify(summary.stars), JSON.stringify(briefSteps(d, got, 'bye', true, done)), JSON.stringify(outroMessages({ stats: buildStats([], summary, d), summary, dialog: d })))
  }
  return out.join('\n')
}

describe('независимость второго финала', () => {
  it('B собран из каркаса «Новый финал»: проверка чиста, круговой путь холста без потерь, id свой', () => {
    expect(validateDialog(B, { takenIds: [A.id] })).toEqual([])
    expect(roundTripProblems(B)).toEqual([])
    expect(isSampleCopy(B)).toBe(false)
    expect(migrateDialog(B)).toBe(B)
  })
  it('в чате до и после, кнопках, задании, карточке и звёздах B нет пиццы и «Микафе»', () => {
    expect(allTexts(B)).not.toMatch(/пицц|pizza|mikafe|микафе/i)
    expect(allTexts(B)).toMatch(/чай/) // свои тексты на месте
  })
  it('коробки нет: ни по ходу сцены, ни в конце; словарик образца не подставляется', () => {
    expect(pickupOf(B)).toBe('none')
    expect(pizzaReady(B, true, true)).toBe(false)
    expect(wordTipOf(B, 'large')).toBe(null)
  })
  it('ключи хранения B не совпадают с ключами A: озвучка, корзина, замечания', () => {
    expect(voiceKeyOf(B)).not.toBe(voiceKeyOf(A))
    expect(trashKeyOf(B)).not.toBe(trashKeyOf(A))
    const store = new Map(); const ls = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) }
    saveFinalNotes(B.id, [{ id: 'n1', text: 'про чай' }], ls)
    expect(loadFinalNotes(A.id, ls)).toEqual([])
  })
  it('занятый id — ошибка проверки; «Дать новый id» даёт свободный', () => {
    expect(validateDialog(B, { takenIds: [B.id] }).filter(p => p.path === 'id').map(p => p.level)).toEqual(['error'])
    expect(validateDialog(A, { takenIds: [A.id] }).some(p => p.path === 'id' && p.level === 'error')).toBe(true) // второй «mikafe-pizza» не записать
    expect(validateDialog(A)).toEqual([]) // без списка (final-gate) проверка пропускается
    expect(freeId(B.id, [B.id, 'cafe-breakfast-2'])).toBe('cafe-breakfast-3')
  })
})

describe('озвучка: копия не трогает файлы оригинала', () => {
  const lines = collectVoiceLines(A)
  const voiceA = Object.fromEntries(lines.map((l, i) => [l.key, { url: `a-${i}.mp3`, who: l.who, text: l.text }]))
  const urlsA = Object.values(voiceA).map(v => v.url)
  globalThis.URL.createObjectURL ??= () => 'blob:x'
  globalThis.URL.revokeObjectURL ??= () => {}
  for (const [name, make] of [['«Копия как новый»', () => copyAsNew({ ...A, voice: voiceA }, {}, [A.id])], ['смена id', () => patchId({ ...A, voice: voiceA }, 'cafe-lunch')]]) {
    it(`${name}: озвучка рабочая, но унаследованная — переозвучка и сброс не кладут адреса A на удаление`, async () => {
      const copy = make()
      expect(copy.id).not.toBe(A.id)
      expect(copy.sampleRev).toBeUndefined()
      expect(Object.values(copy.voice).map(v => v.url)).toEqual(urlsA) // реплики копии звучат сразу
      expect(ownUrls(copy.voice)).toEqual([]) // «Сбросить озвучку» в копии: в корзину нечего класть
      let n = 0
      const r = await voiceDialog({ dialog: copy, voice: copy.voice, force: true, speak: async () => ({ file: new Blob(['x']), wordTimings: [] }), upload: async () => `b-${n++}.mp3`, probe: async () => 1 })
      expect(r.done).toBe(lines.length)
      expect(r.replaced).toEqual([]) // «Переозвучить всё» в копии: прежние файлы — файлы A, их не удаляем
      expect(ownUrls(r.voice).every(u => u.startsWith('b-'))).toBe(true)
      const again = await voiceDialog({ dialog: copy, voice: r.voice, force: true, keys: [lines[0].key], speak: async () => ({ file: new Blob(['x']), wordTimings: [] }), upload: async () => 'b-new.mp3', probe: async () => 1 })
      expect(again.replaced).toEqual(['b-0.mp3']) // а свой, уже переозвученный файл копия заменяет как обычно
    })
  }
  it('даже если адрес A попал в корзину B, запись B его не удаляет; сбой проверки — не удаляется ничего', async () => {
    const dlgB = { ...B, voice: { hi: { url: 'b-1.mp3' } } }
    const others = { finals: async () => [{ lessonId: 'lesson-A', id: A.id, voice: voiceA }], maps: async () => ({}) }
    const remove = vi.fn(async () => {}); const save = vi.fn(async () => {})
    await purgeVoiceTrash(dlgB, { lessonId: 'lesson-B', load: async () => [...urlsA.slice(0, 3), 'b-old.mp3'], save, remove, foreign: (d, id) => foreignVoiceUrls(d, id, others) })
    expect(remove.mock.calls.map(c => c[0])).toEqual(['b-old.mp3'])
    const remove2 = vi.fn()
    await purgeVoiceTrash(dlgB, { lessonId: 'lesson-B', load: async () => ['b-old.mp3'], save, remove: remove2, foreign: (d, id) => foreignVoiceUrls(d, id, { ...others, finals: async () => { throw new Error('сеть') } }) })
    expect(remove2).not.toHaveBeenCalled()
  })
  it('свежая карта озвучки A из настроек тоже защищена (озвучили, но урок не перезаписали)', async () => {
    const set = await foreignVoiceUrls(B, 'lesson-B', { finals: async () => [], maps: async () => ({ [voiceKeyOf(A)]: { x: { url: 'a-fresh.mp3' } } }) })
    expect([...set]).toEqual(['a-fresh.mp3'])
  })
  it('в урок пишутся и прогреваются только реплики своего диалога', () => {
    const keys = collectVoiceLines(B).map(l => l.key)
    const mixed = { ...voiceA, [keys[0]]: { url: 'b.mp3' } }
    expect(Object.keys(pruneVoice(mixed, keys))).toEqual(Object.keys(mixed).filter(k => keys.includes(k)))
    expect(Object.values(pruneVoice(mixed, keys)).some(v => v.url === 'b.mp3')).toBe(true)
  })
})

describe('образец остаётся образцом, чужой финал под его id — нет', () => {
  const old = (() => { const c = structuredClone(A); delete c.texts; delete c.scene.pickup; delete c.scene.names; return c })()
  it('старая копия владельца (id и ходы образца) переносится и играет с коробкой', () => {
    expect(isSampleCopy(old)).toBe(true)
    expect(migrateDialog(old).texts.hello).toEqual(A.texts.hello)
    expect(pickupOf(old)).toBe('pizzaBox')
  })
  it('свой финал, сохранённый под id образца без texts, не получает текстов, коробки и словарика «Микафе»', () => {
    const own = { ...B, id: A.id, texts: undefined, scene: { ...B.scene, pickup: undefined } }
    expect(isSampleCopy(own)).toBe(false)
    expect(migrateDialog(own)).toBe(own)
    expect(pickupOf(own)).toBe('none')
    expect(wordTipOf(own, 'large')).toBe(null)
    expect(allTexts({ ...own, texts: {} })).not.toMatch(/пицц|pizza|микафе/i)
  })
  it('каркас «Новый финал»: свой id, ничего от образца, запись закрыта, пока стоят заглушки', () => {
    const d = newFinalDialog([A.id, 'final-new'])
    expect(d.id).toBe('final-new-2')
    expect(d).not.toHaveProperty('voice'); expect(d).not.toHaveProperty('sampleRev')
    expect(JSON.stringify(d)).not.toMatch(/пицц|pizza|mikafe|микафе/i)
    expect(d.scene).toMatchObject({ place: 'cafe', npc: 'mia', pickup: 'none' })
    expect(validateDialog(d).filter(p => p.text.startsWith('заполните')).length).toBeGreaterThan(3)
    expect(roundTripProblems(d)).toEqual([])
  })
})
