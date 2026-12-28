// «Микафе» в РЕЖИМЕ ЧАСТЕЙ (владелец 2026-12-04; свод правил финала v8): диалог не выводит ученика на целевую фразу модуля целиком («I'm trying to please both»), а естественно использует
// её части — слово «both» и гибкую конструкцию «I'm trying to …». Пит перед сценой даёт чёткое задание (scene.brief); варианты ответа видны слева от Мии с начала хода;
// любой понятный ответ двигает сцену вперёд (выбор настоящий: маленькая пицца, один вкус), кроме хода про десерт — он обязательный: без «I'm trying to …» сцену не пройти; не поняла — Мия угадывает и уточняет («Large, right?»).
// ПРОСЬБА ПИТА (владелец 2026-12-11): у Пита в сцене свой интерес — пицца для него. Просьбу он говорит в чате перед кафе (кружок), она же scene.brief: карточка перехода, плашка сверху в начале сцены
// и закреплённая строка в его окне. Просьба простая, но ведёт через слова фразы модуля: «обе» → «Both, please», «я стараюсь экономить» → «I'm trying to save money» и ещё три причины: Мия предлагает торт, колу, мороженое и салат.
// Вариативность: у вопросов Мии по два варианта (первый берётся от seed захода).
// УМНАЯ МИЯ (замечания владельца из «Разбора», 2026-12-11): один вкус принимается — Мия один раз предлагает «half and half» отдельным ходом и не повторяется; не та пицца сцену не ломает,
// Пит после кафе грустит, но хвалит (dialog.wish + outro.wishDone / wishMissed). На отказ с причиной Мия отвечает ПО ПРИЧИНЕ и следующее предложение подбирает под неё: экономишь — кола за доллар,
// без сахара — салат; у каждой причины свой ответ (свой интент). Простые отказы разговорные и разные (No, thanks / Not today, thanks / I'm good, thanks) — на них Мия спрашивает «Why not?».
// Образец для редактора финала (⇄ «Образец») и стенда. Прежний образец в режиме целой фразы — mikafeEasy.js.
import { MIKAFE_LESSON } from '../lesson/mikafeLesson.js'
import { BRIEF_STEPS } from './mikafeBrief.js'
import { MIKAFE_TEXTS, MIKAFE_NAMES, MIKAFE_ORDER, MIKAFE_OUTRO } from './mikafeData.js'

const FILL = ['save money', 'eat less sugar', 'eat healthy', 'drink less soda', 'drink less coffee', 'sleep better', 'lose weight', 'be quick', 'eat less']
const PRE = "(no|nope|sorry)? (thanks|thank you)? (i'm|i am|am) trying to"
const YES = '(yes|yeah|sure|okay) (please)?'
const BYE = [{ if: { counter: 'buy', gte: 1 }, goto: 'bye-more' }, { goto: 'bye' }] // что-то купили — Мия прощается иначе («только пицца» было бы неправдой)
const NO = ['no (thanks|thank you)?', 'not today (thanks|thank you)?', "(no)? (i'm|i am) (good|fine|okay) (thanks|thank you)?", 'maybe later']
// Простой отказ и согласие на ходе-предложении сцену дальше не ведут (ответы-возвраты): на отказ Мия спрашивает «почему», на согласие называет цену — пока ученик не объяснит отказ
const WHY_NOT = [{ text: 'Really? Why not?', ru: 'Правда? Почему нет?' }, { text: 'No? Why not?', ru: 'Нет? Почему нет?' }, { text: "It's very good! Why not?", ru: 'Это очень вкусно! Почему нет?' }]
const SURE = [{ text: 'Sure!', ru: 'Конечно!' }], OKAY = [{ text: 'Okay!', ru: 'Хорошо!' }], GOOD = [{ text: 'Good choice!', ru: 'Хороший выбор!' }], I_SEE = [{ text: 'Oh, I see!', ru: 'А, понятно!' }]
const NO_SUGAR = [{ text: 'No sugar? Okay!', ru: 'Без сахара? Хорошо!' }], HEALTHY = [{ text: 'Healthy? Good for you!', ru: 'Правильное питание? Молодец!' }]

/** Причины отказа: ключ → [подстановка, перевод] */
const R = {
  money: ['save money', 'я стараюсь экономить'], sugar: ['eat less sugar', 'я стараюсь есть меньше сахара'], healthy: ['eat healthy', 'я стараюсь питаться правильно'], soda: ['drink less soda', 'я стараюсь пить меньше газировки'],
  less: ['eat less', 'я стараюсь есть меньше'], coffee: ['drink less coffee', 'я стараюсь пить меньше кофе'], sleep: ['sleep better', 'я стараюсь лучше спать'], weight: ['lose weight', 'я стараюсь похудеть'], quick: ['be quick', 'я стараюсь побыстрее'],
}
const said = key => `I'm trying to ${R[key][0]}`
/** Ход-предложение настойчивой Мии. reasons — [ключ причины, реакция Мии, куда дальше?]: у каждой причины свой ответ Мии (она слышит, ЧТО ей сказали). other — ещё подходящие причины без подсказки ([ключ, реакция]).
 *  СТРОГО ПО СМЫСЛУ (журнал владельца 2026-12-20: на кофе ответил «пью меньше газировки» — Мия приняла): «любая причина» больше не принимается. Причина из списка R, которая к этому предложению не подходит,
 *  сцену не ведёт — Мия удивляется (notThis — «But this is coffee!») и ждёт другую; слова не из списка — непонятный ответ («Sorry? Why not?»).
 *  stay — причины, которые здесь не работают ([ключ, реакция]): «экономлю» на колу за доллар — «But it is only one dollar!». Простой отказ — возврат («Why not?»). buy — согласие: [предмет на стойке, как назвать в итоге, эталон ответа, перевод, реакция Мии] */
const offer = ({ id, label, icon, ask, what, reasons, other, stay = [], yes, buy, next, counter, notThis }) => ({
  id, label, role: 'transfer', must: true, visual: { kind: 'cake', items: [icon, 'save money'] }, ask,
  rephrase: [{ text: `${what[0]}? No? Why not?`, ru: `${what[1]}? Нет? Почему нет?` }],
  reprompt: [{ text: 'Sorry? Why not?', ru: 'Простите? Почему нет?' }],
  intents: [
    ...stay.map(([key, react]) => ({ id: `${id}-${key}-stay`, say: `${PRE} ${R[key][0]}`, ideal: said(key), ru: R[key][1], retry: true, react })),
    ...reasons.map(([key, react, to]) => ({ id: `${id}-${key}`, say: `${PRE} ${R[key][0]}`, fillers: [R[key][0]], fresh: true, ideal: said(key), also: [`No thanks, ${said(key)}`], ru: R[key][1], icon, transfer: true, react, ...(counter ? { counter } : {}), ...(to ? { next: to } : {}) })),
    ...other.map(([key, react, to]) => ({ id: `${id}-${key}`, say: `${PRE} ${R[key][0]}`, fillers: [R[key][0]], fresh: true, ideal: said(key), ru: R[key][1], hint: false, transfer: true, react, ...(counter ? { counter } : {}), ...(to ? { next: to } : {}) })),
    ...Object.keys(R).filter(k => ![...stay, ...reasons, ...other].some(([key]) => key === k)).map(key => ({ id: `${id}-${key}-wrong`, say: `${PRE} ${R[key][0]}`, ideal: said(key), ru: R[key][1], hint: false, retry: true, react: notThis })),
    { id: `${id}-no`, say: NO, ideal: 'No, thanks', also: ['Not today, thanks', "I'm good, thanks"], ru: 'нет, спасибо', retry: true, react: WHY_NOT },
    { id: `${id}-yes`, say: [YES, yes, `(yes|yeah|sure|okay) ${yes}`], ideal: buy[2], ru: buy[3], icon, buy: buy[0], buyRu: buy[1], react: buy[4], counter: [counter, 'buy'].filter(Boolean) }, // согласие ПРИНИМАЕТСЯ (владелец 2026-12-20: «всё можно взять, диалог должен быть вариативно естественным»): одна короткая подсказка согласия, покупка встаёт на стойку, Пит в итоге скажет «взято больше, чем просил, но это тоже хорошо»
  ],
  next,
})

// Просьба Пита по шагам (engine/dialogBrief.js): у каждого шага причина Пита — она подталкивает к словам модуля (обе → both; не ем сахар / экономлю / не сплю → I'm trying to …)

export const MIKAFE_PARTS = {
  format: 'pit-dialog',
  v: 1,
  id: 'mikafe-pizza',
  title: 'Микафе',
  scene: { place: 'cafe', npc: 'mia', coach: 'pit', pickup: 'pizzaBox', names: MIKAFE_NAMES, brief: { ru: 'Возьми мне пиццу, обе: сырную и пепперони. Больше ничего не бери', steps: BRIEF_STEPS } },
  texts: MIKAFE_TEXTS,
  target: { phrase: "I'm trying to please both", ru: 'Я пытаюсь угодить обоим', parts: ["I'm trying to", 'both'], words: ['pizza', 'large', 'cheese', 'pepperoni', 'cake', 'trying', 'both'] },
  gloss: {
    a: 'один (артикль)', and: 'и', both: 'обе, оба', bye: 'пока', cake: 'торт', can: 'можем', cheese: 'сыр, сырная', chocolate: 'шоколадный', choice: 'выбор', do: 'делать', dollars: 'долларов', for: 'для', get: 'принести, взять',
    good: 'хороший', half: 'половина', hello: 'здравствуйте', hi: 'привет', i: 'я', is: 'есть (он, она, это)', it: 'это', large: 'большая', like: 'would you like — не желаете', mikafe: 'Микафе (название кафе)', my: 'мой', no: 'нет', of: 'of course — конечно',
    course: 'of course — конечно', okay: 'хорошо, ладно', one: 'одна', only: 'только', or: 'или', pepperoni: 'пепперони', pizza: 'пицца', please: 'пожалуйста', problem: 'no problem — без проблем', really: 'правда?', right: 'верно?', see: 'видеть; I see — понятно',
    cola: 'кола', dollar: 'доллар', salad: 'салат', the: 'the (артикль)', said: 'сказали', that: 'это', another: 'другая', reason: 'причина', again: 'опять', hm: 'хм', here: 'вот; here you go — вот, держите', go: 'идти; here you go — вот, держите', all: 'всё', ready: 'готово', thanks: 'спасибо', not: 'не; why not — почему нет', small: 'маленькая', soon: 'скоро', sorry: 'простите', sure: 'конечно', thank: 'thank you — спасибо', then: 'тогда', thirty: 'тридцать', to: 'к', twenty: 'двадцать', very: 'очень', we: 'мы', welcome: 'добро пожаловать', what: 'что', why: 'почему', "it's": 'это', some: 'немного', ice: 'ice cream — мороженое', cream: 'ice cream — мороженое', something: 'что-нибудь', drink: 'выпить', would: 'would you like — не желаете',
    but: 'но', coffee: 'кофе', five: 'пять', four: 'четыре', great: 'отлично', healthy: 'полезно; правильное питание', idea: 'мысль, идея', know: 'знаю', more: 'ещё, больше', oh: 'а, о', size: 'размер', soda: 'газировка', sugar: 'сахар', this: 'это, этот', today: 'сегодня', which: 'какую, который',
    yes: 'да', you: 'вы, ты',
  },
  // Разбор Пита после сцены — про части фразы, а не про фразу целиком
  // Своего кружка у образца нет (владелец 2026-12-17): идёт обычный — похвала за модуль, «захотелось пиццы», задача, приглашение на репетицию (слова — texts.hello, engine/mikafeData.js).
  // Точная просьба Пита («обе, больше ничего») — в scene.brief: плашка «Пит просит» в сцене.
  lesson: MIKAFE_LESSON, // «урок с Питом» перед кафе (lesson/): весь разговор по шагам
  outro: {
    ...MIKAFE_OUTRO,
    phraseSelf: 'слово {фраза} прозвучало без подсказки, по делу', phraseHelped: 'слово {фраза} прозвучало с моей подсказкой', phraseMissed: 'слово {фраза} пока не прозвучало, в следующий раз попробуй взять обе',
  },
  wish: { intents: ['both', 'both-too', 'half-yes'], ...MIKAFE_ORDER }, // просьба Пита исполнена, если принят один из этих ответов (обе пиццы); нет — Пит грустит, но хвалит: сцену это не ломает
  start: 'hello',
  side: { thanks: [{ text: 'Of course.', ru: 'Разумеется.' }], again: [{ text: 'I know! But why not this one?', ru: 'Знаю! А это почему нет?' }, { text: 'Yes, you said that. Another reason?', ru: 'Да, это вы говорили. Другая причина?' }] },
  // Сцена идёт по тем же шести фразам, что и «урок с Питом» (lesson/mikafeLesson.js), в том же порядке и с теми же короткими ответами бариста. Выбор везде свободный: любой понятный ответ ведёт дальше.
  // «Sorry?», «Again, please», «Slowly, please» работают на любом ходу (общий банк dialogJudge.SIDE_BANK.repeat): Мия повторяет медленнее.
  turns: [
    {
      id: 'hello', label: 'про приветствие', role: 'warmup', pickIntent: 'hi',
      ask: [{ text: 'Hi! Welcome to Mikafe.', ru: 'Привет! Добро пожаловать в Микафе.' }],
      rephrase: [{ text: 'Hello?', ru: 'Здравствуйте?' }], // ученик молчит — Мия переспрашивает с вопросом (в озвучке «как сказать»: Hellooo?)
      reprompt: [{ text: 'Hi! Hello!', ru: 'Привет! Здравствуйте!' }],
      pick: [{ text: 'Okay. Hello to you.', ru: 'Ладно. И вам здравствуйте.' }],
      intents: [{ id: 'hi', say: ['(hi|hello|hey|high|hay|i) (there|mia)?', 'good (morning|afternoon|evening)'], ideal: 'Hello', also: ['Hi', 'Hey'], ru: 'здравствуйте', confirm: [{ text: 'Hello?', ru: 'Здравствуйте?' }], react: [] }],
      next: 'order',
    },
    {
      id: 'order', label: 'про заказ', role: 'warmup', visual: { kind: 'menu', items: ['pizza'] }, pickIntent: 'pizza',
      ask: [{ text: 'What can I get you?', ru: 'Что вам принести?' }, { text: 'What would you like today?', ru: 'Что вы желаете сегодня?' }],
      rephrase: [{ text: 'A pizza for you?', ru: 'Вам пиццу?' }],
      reprompt: [{ text: 'A pizza? Yes or no?', ru: 'Пиццу? Да или нет?' }],
      pick: [{ text: 'Okay. A pizza.', ru: 'Хорошо. Пиццу.' }],
      intents: [{ id: 'pizza', say: ['(yes)? (i would like|i want|can i have)? (a|one)? pizza (please)?', YES], ideal: 'A pizza, please', also: ['One pizza, please'], ru: 'пиццу, пожалуйста', icon: 'pizza', confirm: [{ text: 'A pizza, right?', ru: 'Пиццу, верно?' }], react: SURE }],
      next: 'size',
    },
    {
      id: 'size', label: 'про размер', role: 'choice', visual: { kind: 'sizes', items: ['small', 'large'] }, pickIntent: 'large',
      ask: [{ text: 'Small or large for you?', ru: 'Вам маленькую или большую?' }, { text: 'What size? Small or large?', ru: 'Какой размер? Маленькую или большую?' }],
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
      // Слово «both» звучит по делу: Пит просил обе. Один вкус ПРИНИМАЕТСЯ: Мия один раз предлагает «half and half» (ход half) — косвенно и без повторов; откажется — идём дальше с одной
      id: 'taste', label: 'про вкус', role: 'target', visual: { kind: 'halves', items: ['cheese', 'pepperoni'] }, pickIntent: 'both',
      ask: [{ text: 'And which one? Cheese or pepperoni?', ru: 'А какую? Сырную или пепперони?' }, { text: 'Cheese or pepperoni for you?', ru: 'Вам сырную или пепперони?' }],
      rephrase: [{ text: 'Cheese? Pepperoni? Or both?', ru: 'Сырную? Пепперони? Или обе?' }],
      reprompt: [{ text: 'Cheese? Pepperoni? Both?', ru: 'Сырную? Пепперони? Обе?' }],
      pick: [{ text: 'Okay. Both.', ru: 'Хорошо. Обе.' }],
      intents: [
        { id: 'both', say: ['(i want|i would like)? (both|half and half) (please)?', '(cheese and pepperoni|pepperoni and cheese) (please)?'], ideal: 'Both, please', ru: 'обе, пожалуйста', icon: 'half and half', target: true, confirm: [{ text: 'Both, right?', ru: 'Обе, верно?' }], react: GOOD },
        { id: 'cheese', say: '(only|just)? cheese (please)?', ideal: 'Cheese, please', ru: 'сырную, пожалуйста', icon: 'cheese', hint: false, react: [{ text: 'Cheese, okay!', ru: 'Сырную, хорошо!' }], next: 'half' },
        { id: 'pepperoni', say: '(only|just)? pepperoni (please)?', ideal: 'Pepperoni, please', ru: 'пепперони, пожалуйста', icon: 'pepperoni', hint: false, react: [{ text: 'Pepperoni, okay!', ru: 'Пепперони, хорошо!' }], next: 'half' },
      ],
      next: 'dessert',
    },
    {
      // Сюда попадает только тот, кто выбрал один вкус: Мия предлагает пополам (так она косвенно ведёт к просьбе Пита). Любой ответ ведёт дальше, второй раз она не предлагает
      id: 'half', label: 'про половинки', role: 'choice', visual: { kind: 'halves', items: ['cheese', 'pepperoni'] }, pickIntent: 'half-no',
      ask: [{ text: 'We can do half and half! Would you like that?', ru: 'Можем сделать пополам! Хотите так?' }, { text: 'Or half and half? You get both!', ru: 'Или пополам? Получите обе!' }],
      rephrase: [{ text: 'Half cheese, half pepperoni? Yes or no?', ru: 'Половина сырная, половина пепперони? Да или нет?' }],
      reprompt: [{ text: 'Half and half? Yes or no?', ru: 'Пополам? Да или нет?' }],
      pick: [{ text: 'Okay. Only one then.', ru: 'Хорошо. Тогда одну.' }],
      intents: [
        { id: 'both-too', say: ['(yes|okay|sure)? (i want|i would like)? (both|half and half) (please)?', '(cheese and pepperoni|pepperoni and cheese) (please)?'], ideal: 'Both, please', ru: 'обе, пожалуйста', icon: 'half and half', target: true, confirm: [{ text: 'Both, right?', ru: 'Обе, верно?' }], react: GOOD },
        { id: 'half-yes', say: YES, ideal: 'Yes, please', ru: 'да, пожалуйста', icon: 'half and half', confirm: [{ text: 'Half and half, right?', ru: 'Пополам, верно?' }], react: [{ text: 'Great! Half and half.', ru: 'Отлично! Пополам.' }] },
        { id: 'half-no', say: [...NO, '(no)? (thanks|thank you)? (only|just)? (cheese|pepperoni|one) (please)?'], ideal: 'No, thanks', also: ['Only cheese, please', 'Only pepperoni, please'], ru: 'нет, спасибо', confirm: [{ text: 'Only one, right?', ru: 'Только одну, верно?' }], react: [{ text: 'Okay, no problem!', ru: 'Хорошо, без проблем!' }] },
      ],
      next: 'dessert',
    },
    // НАСТОЙЧИВАЯ И УМНАЯ МИЯ: три предложения подряд, каждый ход ОБЯЗАТЕЛЬНЫЙ (must) — дальше ведёт только отказ с причиной «I'm trying to …», и причина каждый раз НОВАЯ (fresh, повтор — side.again).
    // Мия слышит причину: «экономлю» на торт → кола за доллар → салат; «меньше сахара / правильно питаюсь» → салат → кофе за доллар. «No, thanks» — «Why not?»; «Yes, please» — называет цену (а Пит просил экономить).
    offer({ id: 'dessert', label: 'про торт', icon: 'cake', ask: [{ text: 'Would you like some chocolate cake?', ru: 'Не желаете шоколадного торта?' }, { text: 'Some chocolate cake for you? It is very good!', ru: 'Вам шоколадного торта? Он очень вкусный!' }], what: ['Some cake', 'Торт'],
      reasons: [['money', I_SEE, 'drink'], ['sugar', NO_SUGAR], ['healthy', HEALTHY]], other: [['weight', I_SEE], ['less', I_SEE]], notThis: [{ text: 'Hm? But this is cake!', ru: 'Хм? Но это же торт!' }], yes: '(a|some)? (chocolate)? cake (please)?', buy: ['cake', 'торт', 'Yes, please', 'да, пожалуйста', GOOD], next: 'salad' }),
    offer({ id: 'drink', label: 'про колу', icon: 'cola', counter: 'cola', ask: [{ text: 'A cola then? Only one dollar!', ru: 'Тогда колу? Всего один доллар!' }, { text: 'Then a cola? It is only one dollar!', ru: 'Тогда колу? Она всего один доллар!' }], what: ['A cola', 'Колу'],
      stay: [['money', [{ text: 'But it is only one dollar!', ru: 'Но она всего один доллар!' }, { text: 'One dollar! Why not?', ru: 'Один доллар! Почему нет?' }]]],
      reasons: [['soda', [{ text: 'No soda? I see!', ru: 'Без газировки? Понятно!' }]], ['sugar', NO_SUGAR], ['healthy', HEALTHY]], other: [['weight', I_SEE]], notThis: [{ text: 'Hm? But this is cola!', ru: 'Хм? Но это же кола!' }], yes: '(a|one)? cola (please)?', buy: ['cola', 'кола', 'Sure, a cola', 'конечно, колу', SURE], next: 'salad' }),
    offer({ id: 'salad', label: 'про салат', icon: 'salad', ask: [{ text: 'A salad then? Very healthy!', ru: 'Тогда салат? Очень полезно!' }, { text: 'Then a salad? No sugar!', ru: 'Тогда салат? Без сахара!' }], what: ['A salad', 'Салат'],
      reasons: [['money', I_SEE], ['less', [{ text: 'Okay, okay!', ru: 'Ладно, ладно!' }]]], other: [['quick', OKAY]], notThis: [{ text: 'Hm? But this is a salad!', ru: 'Хм? Но это же салат!' }], yes: '(a|one)? salad (please)?', buy: ['salad', 'салат', 'Okay, a salad', 'хорошо, салат', OKAY], next: [{ if: { counter: 'cola', gte: 1 }, goto: BYE }, { goto: 'coffee' }] }),
    offer({ id: 'coffee', label: 'про кофе', icon: 'coffee', ask: [{ text: 'A coffee then? Only one dollar!', ru: 'Тогда кофе? Всего один доллар!' }, { text: 'Then a coffee? No sugar!', ru: 'Тогда кофе? Без сахара!' }], what: ['A coffee', 'Кофе'],
      reasons: [['coffee', [{ text: 'No coffee? Okay, okay!', ru: 'Без кофе? Ладно, ладно!' }]], ['sleep', [{ text: 'Good idea!', ru: 'Хорошая мысль!' }]], ['money', I_SEE]], other: [['quick', OKAY]], notThis: [{ text: 'Hm? But this is coffee!', ru: 'Хм? Но это же кофе!' }], yes: '(a|one)? coffee (please)?', buy: ['coffee', 'кофе', 'Yes, a coffee', 'да, кофе', SURE], next: BYE }),
    {
      id: 'bye', label: 'про прощание', role: 'close', pickIntent: 'thanks',
      ask: [{ text: 'Only the pizza then! See you soon!', ru: 'Тогда только пицца! До скорой встречи!' }, { text: 'Okay, only the pizza. Thank you, see you soon!', ru: 'Хорошо, только пицца. Спасибо, до скорой встречи!' }],
      pick: [{ text: 'Okay. Bye!', ru: 'Ладно. Пока!' }],
      intents: [{ id: 'thanks', say: ['(okay)? (thanks|thank you) (very much)?', '(bye|goodbye) (bye)?', 'see you (soon)?'], ideal: 'Thank you', also: ['Thanks', 'Bye'], ru: 'спасибо', confirm: [{ text: 'Okay?', ru: 'Хорошо?' }], react: [] }],
      next: 'end',
    },
    {
      id: 'bye-more', label: 'про прощание с покупками', role: 'close', pickIntent: 'thanks2',
      ask: [{ text: 'Here you go! See you soon!', ru: 'Вот, держите! До скорой встречи!' }, { text: 'All ready! Thank you, see you soon!', ru: 'Всё готово! Спасибо, до скорой встречи!' }],
      pick: [{ text: 'Okay. Bye!', ru: 'Ладно. Пока!' }],
      intents: [{ id: 'thanks2', say: ['(okay)? (thanks|thank you) (very much)?', '(bye|goodbye) (bye)?', 'see you (soon)?'], ideal: 'Thank you', also: ['Thanks', 'Bye'], ru: 'спасибо', confirm: [{ text: 'Okay?', ru: 'Хорошо?' }], react: [] }],
      next: 'end',
    },
  ],
}
