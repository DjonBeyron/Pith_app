// Пример финала-диалога «Микафе» (кафе-пиццерия): Мия за стойкой, Пит на созвоне. Целевая фраза модуля — «I'm trying to please both».
// Служит эталоном формата `pit-dialog` и фикстурой тестов; боевые диалоги автор загружает JSON-файлом.
// Ход-перенос (dessert): та же рамка «I'm trying to …» как вежливый отказ от допродажи — применение в жизни, а не повтор заученного.
const RU_BRIEF = 'Сегодня ты заказываешь пиццу друзьям: Аня любит сырную, Том — пепперони. Мия за стойкой, говори с ней по-английски. Я на связи, застрянешь — позови.'
const FILL = ['save money', 'eat less sugar', 'eat healthy', 'lose weight']
const REASON = { id: 'reason', say: "(no)? (thanks|thank you)? i'm trying to **", fillers: FILL, transfer: true, react: [{ text: 'Fair enough, saving is smart!', ru: 'Справедливо, экономить — это разумно!' }], next: 'bill' }

export const MIKAFE = {
  format: 'pit-dialog',
  v: 1,
  id: 'mikafe-pizza',
  title: 'Микафе',
  scene: { place: 'cafe', npc: 'mia', coach: 'pit', brief: { ru: RU_BRIEF } },
  target: { phrase: "I'm trying to please both", words: ['pizza', 'large', 'friends', 'cheese', 'pepperoni', 'cola', 'juice', 'dessert', 'cake', 'trying', 'please'] },
  start: 'order',
  side: { thanks: [{ text: 'You are welcome!', ru: 'Пожалуйста!' }] },
  turns: [
    {
      id: 'order', role: 'warmup', visual: { kind: 'menu', items: ['pizza', 'drink', 'dessert'] },
      ask: [{ text: 'Hi! Welcome to Mikafe. What would you like?', ru: 'Привет! Добро пожаловать в Микафе. Что вы хотите?' }],
      rephrase: ['So, a pizza? What can I get you?'],
      reprompt: ['Sorry, what would you like? A pizza?'],
      intents: [{
        id: 'pizza', say: '(i would like|i want|can i have)? (a)? pizza (please)?', ideal: 'a pizza please',
        react: [{ text: 'A pizza, great!', ru: 'Пицца, отлично!' }],
        recast: [{ text: 'A pizza, sure!', ru: 'Пицца, конечно!' }],
      }],
      next: 'size',
    },
    {
      id: 'size', role: 'choice', visual: { kind: 'sizes', items: ['small', 'large'] },
      ask: [{ text: 'Small or large?', ru: 'Маленькую или большую?' }],
      reprompt: ['Sorry, small or large?'],
      intents: [
        { id: 'large', say: '(a)? (large|big) (one)? (please)?', react: ['A large one, nice!'] },
        { id: 'small', say: '(a)? small (one)? (please)?', react: ['A small one, okay!'] },
      ],
      next: 'taste',
    },
    {
      id: 'taste', role: 'target', visual: { kind: 'halves', items: ['cheese', 'pepperoni'] },
      ask: [{ text: 'So, what do your friends like? Cheese? Pepperoni?', ru: 'Так, что любят ваши друзья? Сыр? Пепперони?' }],
      rephrase: ['Anna likes cheese, right? And Tom likes pepperoni?'],
      reprompt: ['Cheese? Pepperoni? What do your friends like?'],
      intents: [
        { id: 'target', say: "i'm trying to please both", ideal: "I'm trying to please both", target: true,
          react: [{ text: 'Ha! Half and half, then!', ru: 'Ха! Тогда пополам!' }],
          nearRecast: [{ text: 'You are trying to please both, right?', ru: 'Вы пытаетесь угодить обоим, да?' }] },
        { id: 'halfhalf', say: '(half and half|both)', retry: true, react: [{ text: 'Ah, you are trying to please both, right?', ru: 'А, вы пытаетесь угодить обоим, да?' }] },
        { id: 'cheese', say: '(i like)? cheese (please)?', retry: true, react: [{ text: 'Only cheese? What about Tom? He likes pepperoni.', ru: 'Только сыр? А Том? Он любит пепперони.' }] },
        { id: 'pepperoni', say: '(i like)? pepperoni (please)?', retry: true, react: [{ text: 'Only pepperoni? What about Anna? She likes cheese.', ru: 'Только пепперони? А Аня? Она любит сыр.' }] },
      ],
      next: 'drink',
    },
    {
      id: 'drink', role: 'choice', visual: { kind: 'cups', items: ['cola', 'juice'] },
      ask: [{ text: 'And to drink? Cola or juice?', ru: 'А пить? Колу или сок?' }],
      reprompt: ['Sorry, cola or juice?'],
      intents: [
        { id: 'cola', say: '(a)? cola (please)?', react: ['Cola, good!'] },
        { id: 'juice', say: '(a)? juice (please)?', react: ['Juice, good!'] },
      ],
      next: 'dessert',
    },
    {
      id: 'dessert', role: 'transfer', visual: { kind: 'cake', items: ['cake'] },
      ask: [{ text: 'Do you want dessert? A chocolate cake?', ru: 'Хотите десерт? Шоколадный торт?' }],
      rephrase: ['A piece of chocolate cake? Yes or no?'],
      reprompt: ['Sorry, dessert? A chocolate cake?'],
      intents: [
        REASON,
        { id: 'plainno', say: 'no (thanks|thank you)?', react: ['Okay.'], next: 'why' },
        { id: 'cake', say: ['(yes|yeah|sure|okay) (please)?', '(a)? (chocolate)? cake (please)?'], counter: 'extras', react: ['One cake, great!'], next: [{ if: { counter: 'extras', gte: 2 }, goto: 'bigbill' }, { goto: 'more' }] },
      ],
    },
    {
      id: 'why', role: 'transfer', visual: { kind: 'cake', items: ['cake'] },
      ask: [{ text: 'Oh, why not?', ru: 'О, почему нет?' }],
      reprompt: ['Why not? Is it the price?'],
      intents: [REASON, { id: 'dont', say: 'i do not (want|like) (it)?', react: ['That is fine.'], next: 'bill' }],
    },
    {
      id: 'more', role: 'choice', visual: { kind: 'menu', items: ['ice cream', 'salad'] },
      ask: [{ text: 'Anything else? Ice cream? A salad?', ru: 'Что-нибудь ещё? Мороженое? Салат?' }],
      intents: [
        { id: 'yes', say: ['(yes|yeah|sure|okay) (please)?', '(some)? (ice cream|salad) (please)?'], counter: 'extras', react: ['Coming up!'], next: [{ if: { counter: 'extras', gte: 2 }, goto: 'bigbill' }, { goto: 'more' }] },
        { id: 'no', say: 'no (thanks|thank you)?', react: ['Okay!'], next: 'bill' },
      ],
    },
    {
      id: 'bigbill', role: 'transfer', visual: { kind: 'bill', items: ['38'] },
      ask: [{ text: 'That is thirty eight dollars! Wow. Are you sure?', ru: 'Тридцать восемь долларов! Ого. Вы уверены?' }],
      intents: [REASON, { id: 'sure', say: ['(yes|yeah) (i am)?', '(it is|that is) (fine|okay)'], react: ['Okay, big appetite!'], next: 'bill' }],
    },
    {
      id: 'bill', role: 'close', visual: { kind: 'bill', items: ['20'] },
      ask: [{ text: 'That is twenty dollars. Enjoy your pizza!', ru: 'С вас двадцать долларов. Приятного аппетита!' }],
      intents: [{ id: 'thanks', say: '(thanks|thank you) (very much)?', react: ['See you soon!'] }],
      next: 'end',
    },
  ],
}
