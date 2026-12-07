// «Микафе» в РЕЖИМЕ ЧАСТЕЙ (владелец 2026-12-04; свод правил финала v8): диалог не выводит ученика на целевую фразу модуля целиком («I'm trying to please both»), а естественно использует
// её части — слово «both» и гибкую конструкцию «I'm trying to …». Пит перед сценой даёт чёткое задание (scene.brief); варианты ответа видны слева от Мии с начала хода;
// любой понятный ответ двигает сцену вперёд (выбор настоящий: маленькая пицца, один вкус, торт за 30 долларов — всё принимается); не поняла — Мия угадывает и уточняет («Large, right?»).
// Образец для редактора финала (⇄ «Образец») и стенда. Прежний образец в режиме целой фразы — mikafeEasy.js.
const FILL = ['save money', 'eat less sugar', 'eat healthy', 'lose weight']
const SAY_REASON = "(no)? (thanks|thank you|sorry)? i'm trying to **"
const YES = '(yes|yeah|sure|okay) (please)?'
const NO_CAKE = [{ text: 'No cake, right?', ru: 'Без торта, верно?' }]
const reason = (react, next) => ({ id: 'reason', say: SAY_REASON, fillers: FILL, ideal: "No thanks, I'm trying to save money", ru: 'нет, спасибо, я пытаюсь экономить', icon: 'save money', transfer: true, confirm: NO_CAKE, react: [react], next })
const cake = { id: 'cake', say: [YES, '(a)? (chocolate)? cake (please)?'], ideal: 'Yes, please', ru: 'да, пожалуйста', icon: 'cake', confirm: [{ text: 'A cake, right?', ru: 'Торт, верно?' }], react: [{ text: 'A cake! Good choice.', ru: 'Торт! Хороший выбор.' }], next: 'bill30' }
const thanks = { id: 'thanks', say: ['(okay)? (thanks|thank you) (very much)?', '(bye|goodbye)', 'here you are'], ideal: 'Thank you', ru: 'спасибо', confirm: [{ text: 'Okay?', ru: 'Хорошо?' }], react: [{ text: 'Thank you. See you soon!', ru: 'Спасибо. До скорой встречи!' }] }
const BOTH_OK = [{ text: 'Both! Half and half. Good.', ru: 'Обе! Пополам. Хорошо.' }]
const BOTH_Q = [{ text: 'Both, right?', ru: 'Обе, верно?' }]

export const MIKAFE_PARTS = {
  format: 'pit-dialog',
  v: 1,
  id: 'mikafe-pizza',
  title: 'Микафе',
  scene: { place: 'cafe', npc: 'mia', coach: 'pit', brief: { ru: 'Закажи пиццу для Ани и Тома: Аня любит сырную, Том — пепперони, возьми обе. От торта откажись: ты экономишь' } },
  target: { phrase: "I'm trying to please both", ru: 'Я пытаюсь угодить обоим', parts: ["I'm trying to", 'both'], words: ['pizza', 'large', 'cheese', 'pepperoni', 'cake', 'trying', 'both'] },
  gloss: {
    a: 'один (артикль)', and: 'и', both: 'обе, оба', bye: 'пока', cake: 'торт', can: 'можем', cheese: 'сыр, сырная', chocolate: 'шоколадный', choice: 'выбор', do: 'делать', dollars: 'долларов', for: 'для',
    good: 'хороший', half: 'половина', hello: 'здравствуйте', hi: 'привет', i: 'я', is: 'есть (он, она, это)', it: 'это', large: 'большая', mikafe: 'Микафе (название кафе)', my: 'мой', no: 'нет', of: 'of course — конечно',
    course: 'of course — конечно', okay: 'хорошо, ладно', one: 'одна', only: 'только', or: 'или', pepperoni: 'пепперони', pizza: 'пицца', please: 'пожалуйста', really: 'правда?', right: 'верно?', see: 'видеть; I see — понятно',
    small: 'маленькая', soon: 'скоро', sorry: 'простите', thank: 'thank you — спасибо', then: 'тогда', thirty: 'тридцать', to: 'к', twenty: 'двадцать', very: 'очень', we: 'мы', welcome: 'добро пожаловать',
    yes: 'да', you: 'вы, ты',
  },
  // Разбор Пита после сцены — про части фразы, а не про фразу целиком
  // Кружок Пита перед разминкой (владелец 2026-12-07): без приветствия, сразу где мы и что будет
  intro: [{ kind: 'circle', lines: ['Микафе уже совсем рядом', 'давай немного разомнёмся, а потом отправимся за вкусняшками'] }],
  // «Репетиция заказа» перед кафе (drill/dialogDrill.js): слова («как сказать …») → фразы по ситуации (cue) → те же фразы в ответ на вопрос из кафе (ask / askRu)
  drill: {
    items: [
      { en: 'large', ru: 'большая' }, { en: 'small', ru: 'маленькая' }, { en: 'cheese', ru: 'сырная' }, { en: 'pepperoni', ru: 'пепперони' }, { en: 'both', ru: 'обе' },
      { en: 'Large, | please', ru: 'большую, пожалуйста', cue: 'тебе нужна большая', ask: 'Small or large?', askRu: 'Маленькую или большую?' },
      { en: 'Both, | please', ru: 'обе, пожалуйста', cue: 'а если хочешь и сырную, и пепперони', ask: 'Cheese or pepperoni?', askRu: 'Сырную или пепперони?' },
      { en: 'No, | thanks', ru: 'нет, спасибо', cue: 'а если предложенный торт не нужен', ask: 'And a chocolate cake?', askRu: 'И шоколадный торт?' },
      { en: "I'm trying to | save money", ru: 'я стараюсь экономить', cue: 'а если ты экономишь', ask: 'My cake is very good. No?', askRu: 'Мой торт очень хорош. Нет?' },
      { en: "I'm trying to | eat healthy", ru: 'я стараюсь есть полезное', cue: 'а если ты на диете' },
    ],
  },
  outro: {
    phraseSelf: 'слово {фраза} ты сказал сам, по делу', phraseHelped: 'слово {фраза} прозвучало с моей подсказкой', phraseMissed: 'слово {фраза} пока не прозвучало, в следующий раз попробуй взять обе',
    transferSelf: 'и конструкция I\'m trying to прозвучала сама, в живом разговоре', transferHelped: 'конструкция I\'m trying to прозвучала с моей подсказкой', transferMissed: 'конструкция I\'m trying to пока не прозвучала, в следующий раз объясни Мие, почему без торта',
  },
  start: 'hello',
  side: { thanks: [{ text: 'Of course.', ru: 'Разумеется.' }] },
  turns: [
    {
      id: 'hello', label: 'про приветствие', role: 'warmup', pickIntent: 'hi',
      ask: [{ text: 'Hi! Welcome to Mikafe.', ru: 'Привет! Добро пожаловать в Микафе.' }],
      rephrase: [{ text: 'Hello!', ru: 'Здравствуйте!' }],
      reprompt: [{ text: 'Hi! Hello!', ru: 'Привет! Здравствуйте!' }],
      pick: [{ text: 'Okay. Hello to you.', ru: 'Ладно. И вам здравствуйте.' }],
      intents: [{ id: 'hi', say: ['(hi|hello|hey|high|hay|i) (there|mia)?', 'good (morning|afternoon|evening)'], ideal: 'Hi', ru: 'привет', confirm: [{ text: 'Hello?', ru: 'Здравствуйте?' }], react: [] }],
      next: 'order',
    },
    {
      id: 'order', label: 'про заказ', role: 'warmup', visual: { kind: 'menu', items: ['pizza'] }, pickIntent: 'pizza',
      ask: [{ text: 'A pizza for you?', ru: 'Вам пиццу?' }],
      rephrase: [{ text: 'Pizza? Yes or no?', ru: 'Пиццу? Да или нет?' }],
      reprompt: [{ text: 'A pizza? Yes or no?', ru: 'Пиццу? Да или нет?' }],
      pick: [{ text: 'Okay. A pizza.', ru: 'Хорошо. Пиццу.' }],
      intents: [
        { id: 'pizza', say: ['(yes)? (i would like|i want|can i have)? (a)? pizza (please)?', YES], ideal: 'A pizza, please', ru: 'пиццу, пожалуйста', icon: 'pizza', confirm: [{ text: 'A pizza, right?', ru: 'Пиццу, верно?' }], react: [{ text: 'A pizza. Good choice.', ru: 'Пицца. Хороший выбор.' }] },
        { id: 'nopizza', say: 'no (thanks|thank you)?', retry: true, react: [{ text: 'No? Sorry, we only do pizza. A pizza?', ru: 'Нет? Простите, мы делаем только пиццу. Пиццу?' }] }, // единственный возврат: в кафе просто нет другого
      ],
      next: 'size',
    },
    {
      id: 'size', label: 'про размер', role: 'choice', visual: { kind: 'sizes', items: ['small', 'large'] }, pickIntent: 'large',
      ask: [{ text: 'Small or large?', ru: 'Маленькую или большую?' }],
      rephrase: [{ text: 'One pizza. Small? Or large?', ru: 'Одна пицца. Маленькая? Или большая?' }],
      reprompt: [{ text: 'Small? Or large?', ru: 'Маленькую? Или большую?' }],
      pick: [{ text: 'Okay. Large.', ru: 'Хорошо. Большую.' }],
      intents: [
        { id: 'large', say: '(a)? (large|big) (one|pizza)? (please)?', ideal: 'Large, please', ru: 'большую, пожалуйста', icon: 'large', confirm: [{ text: 'Large, right?', ru: 'Большую, верно?' }], react: [{ text: 'Large. Of course.', ru: 'Большую. Конечно.' }] },
        { id: 'small', say: '(a)? small (one|pizza)? (please)?', ideal: 'Small, please', ru: 'маленькую, пожалуйста', icon: 'small', confirm: [{ text: 'Small, right?', ru: 'Маленькую, верно?' }], react: [{ text: 'Small. Okay.', ru: 'Маленькую. Хорошо.' }] },
      ],
      next: 'taste',
    },
    {
      // Слово «both» звучит по делу: вкусов два, друзей двое. Один вкус — тоже ответ: Мия предложит пополам (ход more), и это второй шанс на «both»
      id: 'taste', label: 'про вкус', role: 'target', visual: { kind: 'halves', items: ['cheese', 'pepperoni'] }, pickIntent: 'both',
      ask: [{ text: 'Cheese or pepperoni?', ru: 'Сырную или пепперони?' }],
      rephrase: [{ text: 'Cheese? Pepperoni? Or both?', ru: 'Сырную? Пепперони? Или обе?' }],
      reprompt: [{ text: 'Cheese? Pepperoni? Both?', ru: 'Сырную? Пепперони? Обе?' }],
      pick: [{ text: 'Okay. Both.', ru: 'Хорошо. Обе.' }],
      intents: [
        { id: 'both', say: ['(i want|i would like)? (both|half and half) (please)?', '(cheese and pepperoni|pepperoni and cheese) (please)?'], ideal: 'Both, please', ru: 'обе, пожалуйста', icon: 'half and half', target: true, confirm: BOTH_Q, react: BOTH_OK, next: 'dessert' },
        { id: 'cheese', say: '(only)? cheese (please)?', ideal: 'Cheese, please', ru: 'сырную, пожалуйста', icon: 'cheese', confirm: [{ text: 'Cheese, right?', ru: 'Сырную, верно?' }], react: [{ text: 'Cheese. Okay.', ru: 'Сырную. Хорошо.' }], next: 'more' },
        { id: 'pepperoni', say: '(only)? pepperoni (please)?', ideal: 'Pepperoni, please', ru: 'пепперони, пожалуйста', icon: 'pepperoni', confirm: [{ text: 'Pepperoni, right?', ru: 'Пепперони, верно?' }], react: [{ text: 'Pepperoni. Okay.', ru: 'Пепперони. Хорошо.' }], next: 'more' },
      ],
    },
    {
      id: 'more', label: 'про пополам', role: 'target', visual: { kind: 'halves', items: ['half and half'] }, pickIntent: 'one',
      ask: [{ text: 'We can do half and half. Both?', ru: 'Можем сделать пополам. Обе?' }],
      rephrase: [{ text: 'Half and half? Both?', ru: 'Пополам? Обе?' }],
      reprompt: [{ text: 'Both? Yes or no?', ru: 'Обе? Да или нет?' }],
      pick: [{ text: 'Okay. Only one.', ru: 'Хорошо. Только одну.' }],
      intents: [
        { id: 'yesboth', say: ['(yes|okay)? (both|half and half) (please)?'], ideal: 'Yes, both', ru: 'да, обе', icon: 'half and half', target: true, confirm: BOTH_Q, react: BOTH_OK },
        { id: 'yes', say: YES, hint: false, confirm: BOTH_Q, react: BOTH_OK },
        { id: 'one', say: ['no (thanks|thank you)?', 'only one (please)?'], ideal: 'No, thanks', ru: 'нет, спасибо', confirm: [{ text: 'Only one, right?', ru: 'Только одну, верно?' }], react: [{ text: 'Okay. Only one.', ru: 'Хорошо. Только одну.' }] },
      ],
      next: 'dessert',
    },
    {
      // Конструкция «I'm trying to …» звучит по делу: вежливо отказаться и объяснить. Просто «No, thanks» — тоже ответ: Мия переспросит (ход sure) — второй шанс на конструкцию
      id: 'dessert', label: 'про десерт', role: 'transfer', visual: { kind: 'cake', items: ['cake'] }, pickIntent: 'plainno',
      ask: [{ text: 'And a chocolate cake?', ru: 'И шоколадный торт?' }],
      rephrase: [{ text: 'A cake? Yes or no?', ru: 'Торт? Да или нет?' }],
      reprompt: [{ text: 'A cake? Yes? No?', ru: 'Торт? Да? Нет?' }],
      pick: [{ text: 'Okay. No cake.', ru: 'Хорошо. Без торта.' }],
      intents: [
        reason({ text: 'I see. No cake, then.', ru: 'Понятно. Тогда без торта.' }, 'bill'),
        { id: 'plainno', say: 'no (thanks|thank you)?', ideal: 'No, thanks', ru: 'нет, спасибо', confirm: NO_CAKE, react: [{ text: 'No cake? Really?', ru: 'Без торта? Правда?' }], next: 'sure' },
        cake,
      ],
    },
    {
      id: 'sure', label: 'про отказ', role: 'transfer', visual: { kind: 'reasons', items: ['save money', 'eat healthy'] }, pickIntent: 'no',
      ask: [{ text: 'My cake is very good. No?', ru: 'Мой торт очень хорош. Нет?' }],
      rephrase: [{ text: 'A cake? Yes or no?', ru: 'Торт? Да или нет?' }],
      reprompt: [{ text: 'A cake? Yes? No?', ru: 'Торт? Да? Нет?' }],
      pick: [{ text: 'Okay, okay. No cake.', ru: 'Ладно, ладно. Без торта.' }],
      intents: [
        { ...reason({ text: 'I see. No cake, then.', ru: 'Понятно. Тогда без торта.' }, 'bill'), ideal: "I'm trying to save money", ru: 'я пытаюсь экономить' },
        { id: 'healthy', say: "(no)? (thanks|thank you|sorry)? i'm trying to eat healthy", ideal: "I'm trying to eat healthy", ru: 'я пытаюсь питаться правильно', icon: 'eat healthy', transfer: true, confirm: NO_CAKE, react: [{ text: 'I see. No cake, then.', ru: 'Понятно. Тогда без торта.' }], next: 'bill' },
        { id: 'no', say: '(no|nope) (thanks|thank you)?', hint: false, confirm: NO_CAKE, react: [{ text: 'Okay, okay. No cake.', ru: 'Ладно, ладно. Без торта.' }], next: 'bill' },
        { ...cake, hint: false },
      ],
    },
    {
      id: 'bill', label: 'про счёт', role: 'close', visual: { kind: 'bill', items: ['20'] }, pickIntent: 'thanks',
      ask: [{ text: 'Twenty dollars, please.', ru: 'Двадцать долларов, пожалуйста.' }],
      pick: [{ text: 'Okay. Bye!', ru: 'Ладно. Пока!' }],
      intents: [thanks],
      next: 'end',
    },
    {
      id: 'bill30', label: 'про счёт', role: 'close', visual: { kind: 'bill', items: ['30'] }, pickIntent: 'thanks',
      ask: [{ text: 'Thirty dollars, please.', ru: 'Тридцать долларов, пожалуйста.' }],
      pick: [{ text: 'Okay. Bye!', ru: 'Ладно. Пока!' }],
      intents: [thanks],
      next: 'end',
    },
  ],
}
