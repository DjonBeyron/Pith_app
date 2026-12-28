// Пробный финал «Завтрак» для тестов независимости: собран из каркаса «Новый финал» (newFinal.js) и заполнен своим содержанием — чай без сахара, место то же (кафе), ничего
// от образца «Микафе». В приложение не подключён: его берут только тесты (independence.test.js) как «второй финал владельца».
import { newFinalDialog } from './newFinal.js'

const L = (text, ru) => [{ text, ru }]
const it = (id, say, ideal, ru, react, confirm, extra = {}) => ({ id, say, ideal, ru, confirm: L(...confirm), react: react ? L(...react) : [], ...extra })

/** taken — id финалов других уроков: каркас получает свободный id, затем автор даёт свой */
export function breakfastFinal(taken = []) {
  const base = newFinalDialog(taken)
  return {
    ...base, id: 'cafe-breakfast', title: 'Завтрак',
    scene: { ...base.scene, names: { place: { sign: 'SUNNY' } }, brief: { ru: 'Возьми мне чай без сахара', steps: [{ ru: 'Заказать чай', got: ['tea'] }, { ru: 'Без сахара', got: ['nosugar'], fail: ['sugar'] }] } },
    texts: { hello: ['модуль про привычки позади', 'я проспал завтрак, выручишь?'], task: 'Нужно взять мне чай без сахара', starsMissed: 'чай не тот', starsExtra: 'взято лишнее', ask: 'порепетируем или сразу за чаем?', rehearse: 'давай разок прогоним' },
    target: { phrase: 'I usually drink tea', ru: 'Я обычно пью чай', parts: ['I usually', 'tea'], words: ['usually', 'tea', 'sugar'] },
    lesson: {
      intro: ['пройдём завтрак по шагам'], key: 'I usually', moduleWords: ['usually', 'tea'], noTap: 'сначала нажми на фразу', idle: ['скажи фразу вслух'], tries: ['попробуй'],
      hideTr: ['скрою перевод', 'не буду проговаривать', 'вернуть можно кнопкой'], outro: 'всё, пошли за чаем',
      steps: [
        { id: 'hello', bridge: ['тебе говорят'], ask: { text: 'Good morning!', ru: 'Доброе утро!' }, mean: 'это значит, доброе утро', pills: [{ en: 'Good morning', ru: 'доброе утро' }, { en: 'Hello', ru: 'здравствуйте' }], pick: 0, turn: 'теперь ты' },
        { id: 'order', bridge: ['тебя спросят, что принести'], ask: { text: 'What do you usually drink?', ru: 'Что вы обычно пьёте?' }, mean: 'это значит, что вы обычно пьёте', pills: [{ en: 'I usually drink tea', ru: 'я обычно пью чай' }], pick: 0, turn: 'твоя очередь' },
      ],
    },
    outro: { wishDone: 'Ура, {заказ}, спасибо ☕', wishMissed: 'Спасибо за чай, только {что}, эх', bye: 'до завтра, выспись' },
    wish: { intents: ['nosugar'], misses: [{ unless: ['nosugar'], cases: [{ got: 'sugar', text: 'он с сахаром, а я просил без' }] }], item: { name: 'чай', after: [{ got: ['nosugar'], text: ' без сахара' }] } },
    side: { thanks: L('My pleasure.', 'Не за что.') },
    turns: [
      { id: 'hello', label: 'про приветствие', role: 'warmup', pickIntent: 'morning', ask: L('Good morning!', 'Доброе утро!'), rephrase: L('Morning?', 'Утро?'), reprompt: L('Good morning to you!', 'Доброе утро вам!'), pick: L('Okay. Morning.', 'Ладно. Утро.'),
        intents: [it('morning', ['(good)? morning', '(hi|hello)'], 'Good morning', 'доброе утро', null, ['Morning?', 'Утро?'], { also: ['Hello'] })], next: 'order' },
      { id: 'order', label: 'про напиток', role: 'target', visual: { kind: 'cups', items: ['tea', 'coffee'] }, pickIntent: 'tea', ask: L('What do you usually drink?', 'Что вы обычно пьёте?'), rephrase: L('Tea or coffee?', 'Чай или кофе?'), reprompt: L('Tea? Coffee?', 'Чай? Кофе?'),
        pick: L('Okay. Tea.', 'Ладно. Чай.'), choices: L('Tea or coffee?', 'Чай или кофе?'),
        intents: [it('tea', ['(i usually drink)? tea (please)?'], 'I usually drink tea', 'я обычно пью чай', ['Nice.', 'Славно.'], ['Tea, right?', 'Чай, верно?'], { target: true, also: ['Tea, please'], icon: 'tea' })], next: 'sugar' },
      { id: 'sugar', label: 'про сахар', role: 'choice', visual: { kind: 'cups', items: ['tea'] }, pickIntent: 'nosugar', ask: L('With sugar?', 'С сахаром?'), rephrase: L('Sugar? Yes or no?', 'Сахар? Да или нет?'), reprompt: L('Sugar or no sugar?', 'С сахаром или без?'), pick: L('Okay. No sugar.', 'Ладно. Без сахара.'),
        intents: [it('nosugar', ['no (sugar)? (thanks|please)?', 'without sugar'], 'No sugar, please', 'без сахара', ['Got it.', 'Поняла.'], ['No sugar?', 'Без сахара?']), it('sugar', ['(yes|with sugar) (please)?'], 'Yes, please', 'да, пожалуйста', ['Sweet.', 'Сладко.'], ['Sugar?', 'Сахар?'])], next: 'bye' },
      { id: 'bye', label: 'про прощание', role: 'close', pickIntent: 'thanks', ask: L('Have a nice day!', 'Хорошего дня!'), pick: L('Okay. Bye!', 'Ладно. Пока!'), intents: [it('thanks', ['(thanks|thank you)', 'bye'], 'Thank you', 'спасибо', null, ['Okay?', 'Хорошо?'])], next: 'end' },
    ],
  }
}
