import { describe, it, expect } from 'vitest'
import { circleText } from './circleText.js'
import { collectVoiceLines, circleVoiceLines, voiceKey } from './dialogVoice.js'
import { joinKeyOf } from './ui/circleJoin.js'
import { introMessages, outroText, INTRO_LINES, OUTRO_VOICE } from './ui/dialogChatText.js'
import { validateDialog } from './engine/dialogModel.js'
import { MIKAFE } from './engine/mikafeSample.js'

describe('circleText: один кружок — один текст', () => {
  it('реплики через пробел; без знака в конце — запятая (кроме последней), свой знак не дублируется', () => {
    expect(circleText(['раз', 'два?', 'три,', 'четыре'])).toBe('раз, два? три, четыре')
    expect(circleText(['  одна   реплика  '])).toBe('одна реплика')
    expect(circleText(['а', '', '___', 'б'])).toBe('а, б')
    expect(circleText(undefined)).toBe('')
  })
})

describe('озвучка кружка', () => {
  const texts = d => collectVoiceLines(d).map(l => l.text)
  it('в списке на озвучку кружок — одна строка, отдельных реплик нет', () => {
    const list = texts(MIKAFE)
    expect(list).toContain(circleText(introMessages(MIKAFE)[0].lines))
    for (const t of INTRO_LINES) expect(list).not.toContain(t)
    for (const t of Object.values(OUTRO_VOICE)) { expect(list).toContain(circleText([t, outroText(MIKAFE, 'bye')])); expect(list).not.toContain(t) }
    expect(list).not.toContain(outroText(MIKAFE, 'bye'))
  })
  it('кружок второго визита — тоже одна строка', () => {
    const list = texts({ revisit: { intro: [{ kind: 'circle', lines: ['раз', 'два'] }] } })
    expect(list).toContain('раз, два')
    expect(list).not.toContain('раз')
  })
  const entry = (n, duration = 1) => ({ url: `https://pub-stand.r2.dev/${n}.mp3`, duration })
  const old = { [voiceKey('раз')]: entry('a'), [voiceKey('два')]: entry('b') }
  it('есть цельный файл — одна реплика с ним, склеивать нечего', () => {
    const lines = circleVoiceLines(['раз', 'два'], { ...old, [voiceKey('раз, два')]: entry('w', 3) })
    expect(lines).toEqual([{ text: 'раз, два', audio: entry('w').url, duration: 3 }])
    expect(joinKeyOf(lines)).toBeNull()
  })
  it('цельного нет, есть старые по репликам — они идут в склейку', () => {
    const lines = circleVoiceLines(['раз', 'два'], old)
    expect(lines.map(l => l.audio)).toEqual([entry('a').url, entry('b').url])
    expect(joinKeyOf(lines)).toBeTruthy()
  })
  it('нет ничего — реплики без звука', () => {
    const lines = circleVoiceLines(['раз', 'два'], null)
    expect(lines).toEqual([{ text: 'раз' }, { text: 'два' }])
    expect(joinKeyOf(lines)).toBeNull()
  })
})

describe('проверка финала: длина кружка', () => {
  const warns = d => validateDialog(d).filter(x => /кружок слишком длинный/.test(x.text)).map(x => x.path)
  it('свой кружок длиннее 300 знаков — предупреждение, один раз', () => {
    const long = [{ kind: 'circle', lines: ['а'.repeat(200), 'б'.repeat(150)] }]
    expect(warns({ ...MIKAFE, intro: long })).toEqual(['intro'])
    expect(warns({ ...MIKAFE, revisit: { ...MIKAFE.revisit, intro: long } })).toEqual(['revisit.intro'])
    expect(warns(MIKAFE)).toEqual([])
  })
})
