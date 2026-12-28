import { describe, it, expect } from 'vitest'
import { validateDialog } from './dialogModel.js'
import { OUTRO_KEYS, OUTRO_LIVE } from './dialogLintMeta.js'
import { lintLesson } from './dialogLintLesson.js'
import { MIKAFE_PARTS } from './mikafeParts.js'
import { MIKAFE } from './mikafeSample.js'
import { MIKAFE_EASY } from './mikafeEasy.js'
import { OUTRO_TEXT } from '../ui/dialogChatText.js'
import { lessonOf } from '../lesson/lessonScript.js'

const make = fn => { const d = JSON.parse(JSON.stringify(MIKAFE_PARTS)); fn(d); return validateDialog(d) }
const errs = fn => make(fn).filter(p => p.level === 'error').map(p => `${p.path}: ${p.text}`).join(' | ')
const warns = fn => make(fn).filter(p => p.level === 'warn').map(p => `${p.path}: ${p.text}`).join(' | ')
const turn = (d, id) => d.turns.find(t => t.id === id)

describe('линтер финала: образцы чисты', () => {
  it('три образца «Микафе» проходят без ошибок и предупреждений', () => {
    for (const d of [MIKAFE_PARTS, MIKAFE, MIKAFE_EASY]) expect(validateDialog(d)).toEqual([])
  })
})

describe('линтер финала: репетиция (dialog.lesson)', () => {
  it('не объект и пустые шаги — ошибки (в плеере репетиция молча пропадает)', () => {
    expect(lessonOf({ lesson: 'abc' })).toBeNull()
    expect(errs(d => { d.lesson = 'abc' })).toMatch(/lesson: репетиция \(lesson\) должна быть объектом/)
    expect(errs(d => { d.lesson = { steps: [] } })).toMatch(/lesson\.steps: в репетиции нет шагов/)
    expect(errs(d => { d.lesson = { intro: ['привет'] } })).toMatch(/нет шагов/)
    expect(make(d => { delete d.lesson })).toEqual([]) // финал без репетиции — можно
  })
  it('шаг без пилюль; фраза собеседника не из сцены; ответ собеседника не из сцены — предупреждение', () => {
    expect(errs(d => { d.lesson.steps[1].pills = [] })).toMatch(/lesson\.steps\[1\]\.pills: шаг «order»: нет пилюль/)
    expect(errs(d => { d.lesson.steps[1].ask.text = 'What do you want?' })).toMatch(/lesson\.steps\[1\]\.ask: шаг «order»: фразы «What do you want\?» нет среди реплик собеседника/)
    expect(warns(d => { d.lesson.steps[1].reply.text = 'Coming right up!' })).toMatch(/lesson\.steps\[1\]\.reply/)
    expect(errs(d => { turn(d, 'order').ask = [{ text: 'What will it be?', ru: 'Что будете?' }] })).toMatch(/фразы «What can I get you\?» нет среди реплик/) // сцену поменяли — репетиция отстала
    expect(make(d => { d.lesson.steps[6].ask.text = "I'm going to…" }).filter(p => /steps\[6\]\.ask/.test(p.path))).toEqual([]) // silent: фразу называет сам Пит
  })
  it('ключевая фраза не из целевой; русский в английских полях', () => {
    expect(errs(d => { d.lesson.key = 'I want to' })).toMatch(/lesson\.key: ключевая фраза репетиции «I want to» не входит в целевую фразу/)
    expect(errs(d => { d.lesson.steps[0].pills[0].en = 'Привет' })).toMatch(/русский в английском поле \(пилюля\)/)
    expect(errs(d => { d.lesson.steps[0].ask.text = 'Привет! Welcome' })).toMatch(/русский в английском поле \(фраза собеседника\)/)
    expect(errs(d => { d.lesson.key = 'я стараюсь' })).toMatch(/русский в английском поле \(ключевая фраза\)/)
    expect(lintLesson({ ...MIKAFE_PARTS, lesson: null })).toEqual([])
  })
})

describe('линтер финала: просьба Пита и её шаги', () => {
  it('шаг и просьба ссылаются на несуществующий ответ или ход — ошибка (вторая звезда недостижима)', () => {
    expect(errs(d => { d.scene.brief.steps[1].got = ['huge'] })).toMatch(/scene\.brief\.steps\[1\]\.got: шаг «Взять большую порцию»: ответа «huge» в сцене нет — шаг не закроется/)
    expect(errs(d => { d.scene.brief.steps[1].fail = ['tiny'] })).toMatch(/steps\[1\]\.fail: .*ответа «tiny» в сцене нет/)
    expect(errs(d => { d.scene.brief.steps[0] = { ru: 'Дойти до десерта', reach: 'pudding' } })).toMatch(/хода «pudding» в сцене нет/)
    expect(errs(d => { d.scene.brief.steps[0] = { ru: 'Заказать' } })).toMatch(/не сказано, чем он закрывается/)
    expect(errs(d => { d.scene.brief.steps[0].ru = '' })).toMatch(/у шага просьбы нет текста/)
    expect(errs(d => { d.wish.intents = ['both', 'everything'] })).toMatch(/wish\.intents: ответа «everything» в сцене нет/)
    expect(errs(d => { d.wish = {} })).toMatch(/wish\.intents: просьба Пита \(wish\) без списка ответов/)
  })
})

describe('линтер финала: картинки, переводы, общие реплики', () => {
  it('неизвестный вид картинки и неизвестная картинка — ошибки; цена числом — можно', () => {
    expect(errs(d => { turn(d, 'size').visual.kind = 'plates' })).toMatch(/turns\[2\]\.visual\.kind: неизвестный вид картинки хода «plates»/)
    expect(errs(d => { turn(d, 'size').visual.items = ['small', 'umbrella'] })).toMatch(/visual\.items: картинки «umbrella» нет/)
    expect(errs(d => { turn(d, 'size').intents[0].icon = 'huge' })).toMatch(/intents\[0\]\.icon: картинки «huge» нет/)
    expect(make(d => { turn(d, 'size').visual = { kind: 'bill', items: ['20'] } })).toEqual([])
  })
  it('реплика собеседника без перевода — ошибка; русский в side — ошибка', () => {
    expect(errs(d => { delete turn(d, 'order').ask[1].ru })).toMatch(/turns\[1\]\.ask: у реплики «What would you like today\?» нет перевода/)
    expect(errs(d => { turn(d, 'order').intents[0].react = ['Sure!'] })).toMatch(/intents\[0\]\.react: у реплики «Sure!» нет перевода/)
    expect(errs(d => { d.side.thanks = [{ text: 'Не за что', ru: 'Не за что' }] })).toMatch(/side\.thanks: русский в реплике/)
    expect(errs(d => { d.side.again = ['Again?'] })).toMatch(/side\.again: у реплики «Again\?» нет перевода/)
  })
})

describe('линтер финала: id, название, сцена, чат до и после', () => {
  it('id обязателен, латиница-цифры-дефис; id образца у другого диалога — предупреждение', () => {
    expect(errs(d => { delete d.id })).toMatch(/id: у финала нет id/)
    expect(errs(d => { d.id = 'кафе пицца' })).toMatch(/id: id «кафе пицца»: только латиница/)
    expect(errs(d => { d.id = 'cafe_pizza' })).toMatch(/только латиница, цифры и дефис/)
    const other = d => { d.turns.forEach((t, i) => { const was = t.id; t.id = `t${i}`; for (const x of d.turns) { if (x.next === was) x.next = t.id; for (const it of x.intents) if (it.next === was) it.next = t.id } }); d.start = 't0'; delete d.scene.brief.steps; d.lesson = undefined }
    expect(make(d => { other(d); d.turns.forEach(t => { if (Array.isArray(t.next)) t.next = 'end' }) }).filter(p => p.path === 'id').map(p => p.level)).toEqual(['warn'])
    expect(make(d => { turn(d, 'half').label = 'про пополам' })).toEqual([]) // правка текста «Микафе» — это всё ещё «Микафе»
  })
  it('пустые название, сцена, задание — ошибки', () => {
    expect(errs(d => { d.title = ' ' })).toMatch(/title: нет названия финала/)
    expect(errs(d => { delete d.scene })).toMatch(/scene: нет сцены/)
    expect(errs(d => { d.scene.brief = { ru: '' } })).toMatch(/scene\.brief: нет задания Пита/)
  })
  it('чат до сцены: неизвестный вид сообщения и пустое сообщение — ошибки; длинный кружок — предупреждение', () => {
    expect(errs(d => { d.intro = [{ kind: 'video', text: 'привет' }] })).toMatch(/intro\[0\]: неизвестный вид сообщения «video»/)
    expect(errs(d => { d.intro = [{ kind: 'text', text: '' }] })).toMatch(/intro\[0\]: пустое сообщение/)
    expect(errs(d => { d.intro = 'привет' })).toMatch(/intro: свой чат до сцены должен быть списком/)
    expect(make(d => { d.intro = ['привет', { kind: 'voice', text: 'пойдём' }, { kind: 'rules' }, { kind: 'circle', lines: ['идём'] }] })).toEqual([])
    expect(errs(d => { d.intro = [{ kind: 'circle', lines: ['идём'] }, { kind: 'text', text: 'В общем, нужно сгонять в кафе и заказать мне большую пиццу с двумя начинками' }, 'порепетируем или сразу в кафе?'] })).toMatch(/intro\[1\]: сообщение .* приложение ставит само.*intro\[2\]: сообщение/) // копии, оставшиеся от прежнего холста
    const long = make(d => { d.intro = [{ kind: 'circle', lines: ['а'.repeat(301)] }] })
    expect(long.map(p => p.level)).toEqual(['warn'])
    expect(long[0].text).toMatch(/кружок слишком длинный/)
  })
  it('разбор после сцены: неизвестный ключ — предупреждение, длинный текст и не текст — ошибки', () => {
    expect(warns(d => { d.outro.helpSome = 'звал меня' })).toMatch(/outro\.helpSome: неизвестная заготовка разбора/)
    expect(errs(d => { d.outro.wishDone = 'спасибо '.repeat(40) })).toMatch(/outro\.wishDone: текст в чате слишком длинный/)
    expect(errs(d => { d.outro.bye = 'пока '.repeat(80) })).toMatch(/outro\.bye: реплика голосом слишком длинная/)
    expect(errs(d => { d.outro.back = ['вернулись'] })).toMatch(/outro\.back: заготовка разбора должна быть текстом/)
    expect(errs(d => { d.outro = 'пока' })).toMatch(/outro: заготовки разбора/)
  })
  it('список заготовок разбора совпадает с плеером', () => {
    expect([...OUTRO_KEYS].sort()).toEqual(Object.keys(OUTRO_TEXT).sort())
    for (const k of OUTRO_LIVE) expect(OUTRO_KEYS).toContain(k)
  })
})
