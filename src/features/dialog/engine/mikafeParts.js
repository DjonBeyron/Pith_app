// «Микафе» в РЕЖИМЕ ЧАСТЕЙ (владелец 2026-12-04; свод правил финала v8): диалог не выводит ученика на целевую фразу модуля целиком («I'm trying to please both»), а естественно использует
// её части — слово «both» и гибкую конструкцию «I'm trying to …». Пит перед сценой даёт чёткое задание (scene.brief); варианты ответа видны слева от Мии с начала хода;
// любой понятный ответ двигает сцену вперёд (выбор настоящий: маленькая пицца, один вкус, торт — всё принимается); не поняла — Мия угадывает и уточняет («Large, right?»).
// Образец для редактора финала (⇄ «Образец») и стенда. Прежний образец в режиме целой фразы — mikafeEasy.js.
import { MIKAFE_LESSON } from '../lesson/mikafeLesson.js'

const FILL = ['save money', 'eat less sugar', 'eat healthy', 'lose weight']
const SAY_REASON = "(no)? (thanks|thank you|sorry)? i'm trying to **"
const YES = '(yes|yeah|sure|okay) (please)?'
const NO_CAKE = [{ text: 'No cake, right?', ru: 'Без торта, верно?' }]
const SURE = [{ text: 'Sure!', ru: 'Конечно!' }], OKAY = [{ text: 'Okay!', ru: 'Хорошо!' }], GOOD = [{ text: 'Good choice!', ru: 'Хороший выбор!' }], NO_PROBLEM = [{ text: 'No problem!', ru: 'Без проблем!' }]

export const MIKAFE_PARTS = {
  format: 'pit-dialog',
  v: 1,
  id: 'mikafe-pizza',
  title: 'Микафе',
  scene: { place: 'cafe', npc: 'mia', coach: 'pit', brief: { ru: 'Закажи пиццу' } },
  target: { phrase: "I'm trying to please both", ru: 'Я пытаюсь угодить обоим', parts: ["I'm trying to", 'both'], words: ['pizza', 'large', 'cheese', 'pepperoni', 'cake', 'trying', 'both'] },
  gloss: {
    a: 'один (артикль)', and: 'и', both: 'обе, оба', bye: 'пока', cake: 'торт', can: 'можем', cheese: 'сыр, сырная', chocolate: 'шоколадный', choice: 'выбор', do: 'делать', dollars: 'долларов', for: 'для', get: 'принести, взять',
    good: 'хороший', half: 'половина', hello: 'здравствуйте', hi: 'привет', i: 'я', is: 'есть (он, она, это)', it: 'это', large: 'большая', like: 'would you like — не желаете', mikafe: 'Микафе (название кафе)', my: 'мой', no: 'нет', of: 'of course — конечно',
    course: 'of course — конечно', okay: 'хорошо, ладно', one: 'одна', only: 'только', or: 'или', pepperoni: 'пепперони', pizza: 'пицца', please: 'пожалуйста', problem: 'no problem — без проблем', really: 'правда?', right: 'верно?', see: 'видеть; I see — понятно',
    small: 'маленькая', soon: 'скоро', sorry: 'простите', sure: 'конечно', thank: 'thank you — спасибо', then: 'тогда', thirty: 'тридцать', to: 'к', twenty: 'двадцать', very: 'очень', we: 'мы', welcome: 'добро пожаловать', what: 'что', would: 'would you like — не желаете',
    yes: 'да', you: 'вы, ты',
  },
  // Разбор Пита после сцены — про части фразы, а не про фразу целиком
  // Кружок Пита перед уроком (владелец 2026-12-07): без приветствия, сразу где мы и что будет
  intro: [{ kind: 'circle', lines: ['Микафе уже совсем рядом', 'давай сначала пройдём весь разговор вместе, а потом отправимся за вкусняшками'] }],
  lesson: MIKAFE_LESSON, // «урок с Питом» перед кафе (lesson/): весь разговор по шагам
  outro: {
    phraseSelf: 'слово {фраза} ты сказал сам, по делу', phraseHelped: 'слово {фраза} прозвучало с моей подсказкой', phraseMissed: 'слово {фраза} пока не прозвучало, в следующий раз попробуй взять обе',
    transferSelf: 'и конструкция I\'m trying to прозвучала сама, в живом разговоре', transferHelped: 'конструкция I\'m trying to прозвучала с моей подсказкой', transferMissed: 'конструкция I\'m trying to пока не прозвучала, в следующий раз объясни Мие, почему без торта',
  },
  start: 'hello',
  side: { thanks: [{ text: 'Of course.', ru: 'Разумеется.' }] },
  // Сцена идёт по тем же шести фразам, что и «урок с Питом» (lesson/mikafeLesson.js), в том же порядке и с теми же короткими ответами бариста. Выбор везде свободный: любой понятный ответ ведёт дальше.
  // «Sorry?», «Again, please», «Slowly, please» работают на любом ходу (общий банк dialogJudge.SIDE_BANK.repeat): Мия повторяет медленнее.
  turns: [
    {
      id: 'hello', label: 'про приветствие', role: 'warmup', pickIntent: 'hi',
      ask: [{ text: 'Hi! Welcome to Mikafe.', ru: 'Привет! Добро пожаловать в Микафе.' }],
      rephrase: [{ text: 'Hello!', ru: 'Здравствуйте!' }],
      reprompt: [{ text: 'Hi! Hello!', ru: 'Привет! Здравствуйте!' }],
      pick: [{ text: 'Okay. Hello to you.', ru: 'Ладно. И вам здравствуйте.' }],
      intents: [{ id: 'hi', say: ['(hi|hello|hey|high|hay|i) (there|mia)?', 'good (morning|afternoon|evening)'], ideal: 'Hello', ru: 'здравствуйте', confirm: [{ text: 'Hello?', ru: 'Здравствуйте?' }], react: [] }],
      next: 'order',
    },
    {
      id: 'order', label: 'про заказ', role: 'warmup', visual: { kind: 'menu', items: ['pizza'] }, pickIntent: 'pizza',
      ask: [{ text: 'What can I get you?', ru: 'Что вам принести?' }],
      rephrase: [{ text: 'A pizza for you?', ru: 'Вам пиццу?' }],
      reprompt: [{ text: 'A pizza? Yes or no?', ru: 'Пиццу? Да или нет?' }],
      pick: [{ text: 'Okay. A pizza.', ru: 'Хорошо. Пиццу.' }],
      intents: [{ id: 'pizza', say: ['(yes)? (i would like|i want|can i have)? (a|one)? pizza (please)?', YES], ideal: 'A pizza, please', ru: 'пиццу, пожалуйста', icon: 'pizza', confirm: [{ text: 'A pizza, right?', ru: 'Пиццу, верно?' }], react: SURE }],
      next: 'size',
    },
    {
      id: 'size', label: 'про размер', role: 'choice', visual: { kind: 'sizes', items: ['small', 'large'] }, pickIntent: 'large',
      ask: [{ text: 'Small or large?', ru: 'Маленькую или большую?' }],
      rephrase: [{ text: 'One pizza. Small? Or large?', ru: 'Одна пицца. Маленькая? Или большая?' }],
      reprompt: [{ text: 'Small? Or large?', ru: 'Маленькую? Или большую?' }],
      pick: [{ text: 'Okay. Large.', ru: 'Хорошо. Большую.' }],
      intents: [
        { id: 'large', say: '(a)? (large|big) (one|pizza)? (please)?', ideal: 'Large, please', ru: 'большую, пожалуйста', icon: 'large', confirm: [{ text: 'Large, right?', ru: 'Большую, верно?' }], react: OKAY },
        { id: 'small', say: '(a)? small (one|pizza)? (please)?', ideal: 'Small, please', ru: 'маленькую, пожалуйста', icon: 'small', confirm: [{ text: 'Small, right?', ru: 'Маленькую, верно?' }], react: OKAY },
      ],
      next: 'taste',
    },
    {
      // Слово «both» звучит по делу: вкусов два. Один вкус — тоже ответ
      id: 'taste', label: 'про вкус', role: 'target', visual: { kind: 'halves', items: ['cheese', 'pepperoni'] }, pickIntent: 'both',
      ask: [{ text: 'Cheese or pepperoni?', ru: 'Сырную или пепперони?' }],
      rephrase: [{ text: 'Cheese? Pepperoni? Or both?', ru: 'Сырную? Пепперони? Или обе?' }],
      reprompt: [{ text: 'Cheese? Pepperoni? Both?', ru: 'Сырную? Пепперони? Обе?' }],
      pick: [{ text: 'Okay. Both.', ru: 'Хорошо. Обе.' }],
      intents: [
        { id: 'both', say: ['(i want|i would like)? (both|half and half) (please)?', '(cheese and pepperoni|pepperoni and cheese) (please)?'], ideal: 'Both, please', ru: 'обе, пожалуйста', icon: 'half and half', target: true, confirm: [{ text: 'Both, right?', ru: 'Обе, верно?' }], react: GOOD },
        { id: 'cheese', say: '(only)? cheese (please)?', ideal: 'Cheese, please', ru: 'сырную, пожалуйста', icon: 'cheese', confirm: [{ text: 'Cheese, right?', ru: 'Сырную, верно?' }], react: GOOD },
        { id: 'pepperoni', say: '(only)? pepperoni (please)?', ideal: 'Pepperoni, please', ru: 'пепперони, пожалуйста', icon: 'pepperoni', confirm: [{ text: 'Pepperoni, right?', ru: 'Пепперони, верно?' }], react: GOOD },
      ],
      next: 'dessert',
    },
    {
      // Конструкция «I'm trying to …» звучит по делу: вежливо отказаться и объяснить. Просто «No, thanks» и «Yes, please» — тоже ответы
      id: 'dessert', label: 'про десерт', role: 'transfer', visual: { kind: 'cake', items: ['cake', 'save money'] }, pickIntent: 'plainno',
      ask: [{ text: 'Would you like a chocolate cake?', ru: 'Не желаете шоколадный торт?' }],
      rephrase: [{ text: 'A cake? Yes or no?', ru: 'Торт? Да или нет?' }],
      reprompt: [{ text: 'A cake? Yes? No?', ru: 'Торт? Да? Нет?' }],
      pick: [{ text: 'Okay. No cake.', ru: 'Хорошо. Без торта.' }],
      intents: [
        { id: 'reason', say: SAY_REASON, fillers: FILL, ideal: "No thanks, I'm trying to save money", ru: 'нет, спасибо, я стараюсь экономить', icon: 'save money', transfer: true, confirm: NO_CAKE, react: NO_PROBLEM },
        { id: 'plainno', say: 'no (thanks|thank you)?', ideal: 'No, thanks', ru: 'нет, спасибо', confirm: NO_CAKE, react: NO_PROBLEM },
        { id: 'cake', say: [YES, '(a)? (chocolate)? cake (please)?'], ideal: 'Yes, please', ru: 'да, пожалуйста', icon: 'cake', confirm: [{ text: 'A cake, right?', ru: 'Торт, верно?' }], react: SURE },
      ],
      next: 'bye',
    },
    {
      id: 'bye', label: 'про прощание', role: 'close', pickIntent: 'thanks',
      ask: [{ text: 'Thank you. See you soon!', ru: 'Спасибо. До скорой встречи!' }],
      pick: [{ text: 'Okay. Bye!', ru: 'Ладно. Пока!' }],
      intents: [{ id: 'thanks', say: ['(okay)? (thanks|thank you) (very much)?', '(bye|goodbye) (bye)?', 'see you (soon)?'], ideal: 'Thank you', ru: 'спасибо', confirm: [{ text: 'Okay?', ru: 'Хорошо?' }], react: [] }],
      next: 'end',
    },
  ],
}
