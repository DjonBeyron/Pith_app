// Пример финала-диалога «Микафе» (кафе-пиццерия): Мия за стойкой, Пит на созвоне. Целевая фраза модуля — «I'm trying to please both».
// Служит эталоном формата `pit-dialog` и фикстурой тестов; боевые диалоги автор загружает JSON-файлом.
// v3.3.428: целевая фраза — ответ на «почему» (ход both), а не на вопрос-выбор; на обычных ходах Мия после двух непонятных ответов выбирает сама (pick / pickIntent).
// Ход-перенос (dessert): та же рамка «I'm trying to …» как вежливый отказ от допродажи — применение в жизни, а не повтор заученного.
const RU_BRIEF = 'Сегодня заказываешь пиццу друзьям: Аня любит сырную, Том пепперони'
const FILL = ['save money', 'eat less sugar', 'eat healthy', 'lose weight']
const REASON = { id: 'reason', say: "(no)? (thanks|thank you)? i'm trying to **", fillers: FILL, transfer: true, react: [{ text: 'Fair enough, saving is smart!', ru: 'Справедливо, экономить — это разумно!' }], next: 'bill' }

export const MIKAFE = {
  format: 'pit-dialog',
  v: 1,
  id: 'mikafe-pizza',
  title: 'Микафе',
  scene: { place: 'cafe', npc: 'mia', coach: 'pit', brief: { ru: RU_BRIEF } },
  target: { phrase: "I'm trying to please both", ru: 'Я пытаюсь угодить обоим', words: ['pizza', 'large', 'friends', 'cheese', 'pepperoni', 'cola', 'juice', 'dessert', 'cake', 'trying', 'please'] },
  start: 'order',
  side: { thanks: [{ text: 'You are welcome!', ru: 'Пожалуйста!' }] },
  turns: [
    {
      id: 'order', label: 'про заказ', role: 'warmup', visual: { kind: 'menu', items: ['pizza', 'drink', 'dessert'] },
      ask: [{ text: 'Hi! Welcome to Mikafe. What would you like?', ru: 'Привет! Добро пожаловать в Микафе. Что вы хотите?' }],
      rephrase: [{ text: 'So, a pizza? What can I get you?', ru: 'Так, пицца? Что вам принести?' }],
      reprompt: [{ text: 'Sorry, what would you like? A pizza?', ru: 'Извините, что вы хотите? Пиццу?' }],
      intents: [{
        id: 'pizza', say: '(i would like|i want|can i have)? (a)? pizza (please)?', ideal: 'a pizza please',
        react: [{ text: 'A pizza, great!', ru: 'Пицца, отлично!' }],
        recast: [{ text: 'A pizza, sure!', ru: 'Пицца, конечно!' }],
      }],
      next: 'size',
    },
    {
      id: 'size', label: 'про размер', role: 'choice', visual: { kind: 'sizes', items: ['small', 'large'] },
      ask: [{ text: 'Small or large?', ru: 'Маленькую или большую?' }],
      reprompt: [{ text: 'Sorry, small or large?', ru: 'Извините, маленькую или большую?' }],
      intents: [
        { id: 'large', say: '(a)? (large|big) (one)? (please)?', react: [{ text: 'A large one, nice!', ru: 'Большую, отлично!' }] },
        { id: 'small', say: '(a)? small (one)? (please)?', react: [{ text: 'A small one, okay!', ru: 'Маленькую, хорошо!' }] },
      ],
      next: 'taste',
    },
    {
      id: 'taste', label: 'про вкус', role: 'choice', visual: { kind: 'halves', items: ['cheese', 'pepperoni'] }, pickIntent: 'both',
      ask: [{ text: 'And the pizza? Cheese or pepperoni?', ru: 'А пицца? Сырная или пепперони?' }],
      rephrase: [{ text: 'Anna likes cheese, right? And Tom likes pepperoni?', ru: 'Аня любит сыр, верно? А Том любит пепперони?' }],
      reprompt: [{ text: 'Sorry, cheese or pepperoni?', ru: 'Извините, сырная или пепперони?' }],
      pick: [{ text: 'Okay, let me guess. Half and half?', ru: 'Ладно, угадаю. Пополам?' }],
      intents: [
        { id: 'both', say: ['(half and half|both) (please)?', '(cheese and pepperoni|pepperoni and cheese) (please)?'], react: [{ text: 'Half and half?', ru: 'Пополам?' }] },
        { id: 'cheese', say: '(i like)? cheese (please)?', retry: true, react: [{ text: 'Only cheese? What about Tom? He likes pepperoni.', ru: 'Только сыр? А Том? Он любит пепперони.' }] },
        { id: 'pepperoni', say: '(i like)? pepperoni (please)?', retry: true, react: [{ text: 'Only pepperoni? What about Anna? She likes cheese.', ru: 'Только пепперони? А Аня? Она любит сыр.' }] },
      ],
      next: 'both',
    },
    {
      // Целевой ход. Вопрос «почему», а не выбор: на него нельзя ответить одним словом, пройденная фраза — естественный ответ. Мия цель за ученика не произносит:
      // на ответ «по смыслу» она подталкивает началом («So you are trying to…?»), на почти верную форму сначала переспрашивает (nearPrompt), верную форму говорит вторым шагом (nearRecast).
      id: 'both', label: 'про твою фразу', role: 'target', visual: { kind: 'halves', items: ['half and half'] },
      ask: [{ text: 'Hmm, that is more work for me. Why not just one?', ru: 'Хм, мне так больше работы. Почему не одну?' }],
      rephrase: [{ text: 'Why two halves? Why not just cheese?', ru: 'Зачем две половинки? Почему не просто сырную?' }],
      reprompt: [{ text: 'Sorry, why half and half?', ru: 'Извините, почему пополам?' }],
      intents: [
        { id: 'target', say: "i'm trying to please both", ideal: "I'm trying to please both", target: true,
          react: [{ text: 'Ha! That is sweet. Half and half, then!', ru: 'Ха! Как мило. Тогда пополам!' }],
          nearPrompt: [{ text: 'Sorry, you are trying to what?', ru: 'Простите, вы пытаетесь что?' }],
          nearRecast: [{ text: 'You are trying to please both, right?', ru: 'Вы пытаетесь угодить обоим, да?' }] },
        { id: 'friends', say: ['(because)? my friends like (both|different pizza)', '(it is)? for my friends', '(because of)? my friends'], retry: true,
          react: [{ text: 'For your friends? So you are trying to do what?', ru: 'Для друзей? Так что вы пытаетесь сделать?' }] },
      ],
      next: 'drink',
    },
    {
      id: 'drink', label: 'про напиток', role: 'choice', visual: { kind: 'cups', items: ['cola', 'juice'] },
      ask: [{ text: 'And to drink? Cola or juice?', ru: 'А пить? Колу или сок?' }],
      reprompt: [{ text: 'Sorry, cola or juice?', ru: 'Извините, колу или сок?' }],
      intents: [
        { id: 'cola', say: '(a)? cola (please)?', react: [{ text: 'Cola, good!', ru: 'Кола, хорошо!' }] },
        { id: 'juice', say: '(a)? juice (please)?', react: [{ text: 'Juice, good!', ru: 'Сок, хорошо!' }] },
      ],
      next: 'dessert',
    },
    {
      id: 'dessert', label: 'про десерт', role: 'transfer', visual: { kind: 'cake', items: ['cake'] },
      ask: [{ text: 'Do you want dessert? A chocolate cake?', ru: 'Хотите десерт? Шоколадный торт?' }],
      rephrase: [{ text: 'A piece of chocolate cake? Yes or no?', ru: 'Кусочек шоколадного торта? Да или нет?' }],
      reprompt: [{ text: 'Sorry, dessert? A chocolate cake?', ru: 'Извините, десерт? Шоколадный торт?' }],
      intents: [
        REASON,
        { id: 'plainno', say: 'no (thanks|thank you)?', react: [{ text: 'Okay.', ru: 'Хорошо.' }], next: 'why' },
        { id: 'cake', say: ['(yes|yeah|sure|okay) (please)?', '(a)? (chocolate)? cake (please)?'], counter: 'extras', react: [{ text: 'One cake, great!', ru: 'Один торт, отлично!' }], next: [{ if: { counter: 'extras', gte: 2 }, goto: 'bigbill' }, { goto: 'more' }] },
      ],
    },
    {
      id: 'why', label: 'про десерт', role: 'transfer', visual: { kind: 'reasons', items: ['save money', 'eat healthy'] }, // слова для переноса показаны карточками: рамку «I'm trying to…» ученик достаёт сам, а содержание может взять с экрана
      ask: [{ text: 'Oh, why not?', ru: 'О, почему нет?' }],
      reprompt: [{ text: 'Why not? Is it the price?', ru: 'Почему нет? Дело в цене?' }],
      intents: [REASON, { id: 'dont', say: 'i do not (want|like) (it)?', react: [{ text: 'That is fine.', ru: 'Ничего страшного.' }], next: 'bill' }],
    },
    {
      id: 'more', label: 'про добавки', role: 'choice', visual: { kind: 'menu', items: ['ice cream', 'salad'] }, pickIntent: 'no',
      ask: [{ text: 'Anything else? Ice cream? A salad?', ru: 'Что-нибудь ещё? Мороженое? Салат?' }],
      intents: [
        { id: 'yes', say: ['(yes|yeah|sure|okay) (please)?', '(some)? (ice cream|salad) (please)?'], counter: 'extras', react: [{ text: 'Coming up!', ru: 'Сейчас будет!' }], next: [{ if: { counter: 'extras', gte: 2 }, goto: 'bigbill' }, { goto: 'more' }] },
        { id: 'no', say: 'no (thanks|thank you)?', react: [{ text: 'Okay!', ru: 'Хорошо!' }], next: 'bill' },
      ],
    },
    {
      id: 'bigbill', label: 'про большой чек', role: 'transfer', visual: { kind: 'bill', items: ['38'] },
      ask: [{ text: 'That is thirty eight dollars! Wow. Are you sure?', ru: 'Тридцать восемь долларов! Ого. Вы уверены?' }],
      intents: [REASON, { id: 'sure', say: ['(yes|yeah) (i am)?', '(it is|that is) (fine|okay)'], react: [{ text: 'Okay, big appetite!', ru: 'Ну что ж, хороший аппетит!' }], next: 'bill' }],
    },
    {
      id: 'bill', label: 'про счёт', role: 'close', visual: { kind: 'bill', items: ['20'] },
      ask: [{ text: 'That is twenty dollars. Enjoy your pizza!', ru: 'С вас двадцать долларов. Приятного аппетита!' }],
      intents: [{ id: 'thanks', say: '(thanks|thank you) (very much)?', react: [{ text: 'See you soon!', ru: 'До скорой встречи!' }] }],
      next: 'end',
    },
  ],
  // Второй визит (через два дня, revisit/dialogRevisit.js): та же сцена и та же фраза, новое содержание — напитки родителям. Короче первого: выбор → цель → перенос → счёт.
  revisit: {
    brief: { ru: 'Сегодня берёшь напитки родителям: мама любит чай, папа кофе' },
    start: 'drinks',
    turns: [
      {
        id: 'drinks', label: 'про напитки', role: 'choice', visual: { kind: 'cups', items: ['tea', 'coffee'] }, pickIntent: 'both',
        ask: [{ text: 'Hi again! Drinks for your parents? Tea or coffee?', ru: 'Снова привет! Напитки для родителей? Чай или кофе?' }],
        rephrase: [{ text: 'Your mom likes tea, right? And your dad likes coffee?', ru: 'Мама любит чай, верно? А папа любит кофе?' }],
        reprompt: [{ text: 'Sorry, tea or coffee?', ru: 'Извините, чай или кофе?' }],
        pick: [{ text: 'Okay, let me guess. Tea and coffee?', ru: 'Ладно, угадаю. Чай и кофе?' }],
        intents: [
          { id: 'both', say: ['both (please)?', '(tea and coffee|coffee and tea) (please)?'], react: [{ text: 'Tea and coffee?', ru: 'Чай и кофе?' }] },
          { id: 'tea', say: '(a)? tea (please)?', retry: true, react: [{ text: 'Only tea? What about your dad? He likes coffee.', ru: 'Только чай? А папа? Он любит кофе.' }] },
          { id: 'coffee', say: '(a)? coffee (please)?', retry: true, react: [{ text: 'Only coffee? What about your mom? She likes tea.', ru: 'Только кофе? А мама? Она любит чай.' }] },
        ],
        next: 'both2',
      },
      {
        id: 'both2', label: 'про твою фразу', role: 'target', visual: { kind: 'cups', items: ['tea', 'coffee'] },
        ask: [{ text: 'Two different drinks? Why not just tea?', ru: 'Два разных напитка? Почему не просто чай?' }],
        rephrase: [{ text: 'Why tea and coffee? Why not one drink?', ru: 'Зачем и чай, и кофе? Почему не один напиток?' }],
        reprompt: [{ text: 'Sorry, why two drinks?', ru: 'Извините, почему два напитка?' }],
        intents: [
          { id: 'target', say: "i'm trying to please both", ideal: "I'm trying to please both", target: true,
            react: [{ text: 'Aww, good for you. Tea and coffee, then!', ru: 'О, молодец. Тогда чай и кофе!' }],
            nearPrompt: [{ text: 'Sorry, you are trying to what?', ru: 'Простите, вы пытаетесь что?' }],
            nearRecast: [{ text: 'You are trying to please both, right?', ru: 'Вы пытаетесь угодить обоим, да?' }] },
          { id: 'parents', say: ['(because)? my parents like (both|different drinks)', '(it is)? for my parents', '(because of)? my parents'], retry: true,
            react: [{ text: 'For your parents? So you are trying to do what?', ru: 'Для родителей? Так что вы пытаетесь сделать?' }] },
        ],
        next: 'bigcake',
      },
      {
        id: 'bigcake', label: 'про торт', role: 'transfer', visual: { kind: 'reasons', items: ['cake', 'eat healthy', 'save money'] },
        ask: [{ text: 'And a big cake for the table?', ru: 'И большой торт на стол?' }],
        rephrase: [{ text: 'A big chocolate cake? Yes or no?', ru: 'Большой шоколадный торт? Да или нет?' }],
        reprompt: [{ text: 'Sorry, a cake for the table?', ru: 'Извините, торт на стол?' }],
        intents: [
          { id: 'reason2', say: "(no)? (thanks|thank you)? i'm trying to **", fillers: FILL, transfer: true, react: [{ text: 'Good for you!', ru: 'Молодец!' }], next: 'bye' },
          { id: 'plainno', say: 'no (thanks|thank you)?', react: [{ text: 'Okay.', ru: 'Хорошо.' }], next: 'whycake' },
          { id: 'cake', say: ['(yes|yeah|sure|okay) (please)?', '(a)? (big)? cake (please)?'], react: [{ text: 'One big cake, great!', ru: 'Один большой торт, отлично!' }], next: 'bye' },
        ],
      },
      {
        id: 'whycake', label: 'про торт', role: 'transfer', visual: { kind: 'reasons', items: ['eat healthy', 'save money'] },
        ask: [{ text: 'No cake? Why not?', ru: 'Без торта? Почему?' }],
        reprompt: [{ text: 'Why not? Is it too sweet?', ru: 'Почему нет? Слишком сладко?' }],
        intents: [
          { id: 'reason3', say: "(no)? (thanks|thank you)? i'm trying to **", fillers: FILL, transfer: true, react: [{ text: 'Good for you!', ru: 'Молодец!' }], next: 'bye' },
          { id: 'dont', say: 'i do not (want|like) (it)?', react: [{ text: 'That is fine.', ru: 'Ничего страшного.' }], next: 'bye' },
        ],
      },
      {
        id: 'bye', label: 'про счёт', role: 'close', visual: { kind: 'bill', items: ['12'] },
        ask: [{ text: 'That is twelve dollars. Say hi to your parents!', ru: 'С вас двенадцать долларов. Привет родителям!' }],
        intents: [{ id: 'thanks', say: '(thanks|thank you) (very much)?', react: [{ text: 'See you soon!', ru: 'До скорой встречи!' }] }],
        next: 'end',
      },
    ],
  },
}
