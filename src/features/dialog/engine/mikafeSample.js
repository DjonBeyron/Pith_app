// Пример финала-диалога «Микафе» (кафе-пиццерия): Мия за стойкой, Пит на созвоне. Целевая фраза модуля — «I'm trying to please both».
// Служит эталоном формата `pit-dialog` и фикстурой тестов; боевые диалоги автор собирает на холсте финала (canvas/finalTab) или загружает JSON-файлом.
// Сценарий (редакция 2026-12-03, решения владельца):
//  • Мия — та же пафосная Мия, что в игре «Встряхнём память»: говорит свысока, но не грубо и не зло; язык простой (A1–A2);
//  • целевая фраза — ответ на её совет («Why not just pepperoni?»), а не на вопрос-выбор; Мия цель за ученика не произносит;
//  • перенос обязателен на любом пути: и отказ от десерта, и согласие ведут к ходу, где рамка «I'm trying to…» — естественный ответ;
//  • возврат в конце (recall): перед счётом Мия переспрашивает — фраза звучит второй раз;
//  • слова целевой фразы звучат и отдельно, как обычные слова (both — про размер, trying — про новый сок, please — в заказе): линтер следит (looseWords);
//  • второй визит (revisit) — та же сцена через два дня с новым содержанием: напитки родителям.
const RU_BRIEF = 'Сегодня заказываешь пиццу друзьям: Аня любит сырную, Том пепперони. С собой 20 долларов'
const FILL = ['save money', 'eat less sugar', 'eat healthy', 'lose weight']
const SAY_REASON = "(no)? (thanks|thank you)? i'm trying to **"
const TARGET = "I'm trying to please both"
const NEAR = { nearPrompt: [{ text: 'Sorry, you are trying to what?', ru: 'Простите, вы пытаетесь что?' }], nearRecast: [{ text: 'You are trying to please both, yes?', ru: 'Вы пытаетесь угодить обоим, да?' }] }

import { MIKAFE_TEXTS, MIKAFE_NAMES, MIKAFE_ORDER, MIKAFE_OUTRO, MIKAFE_REVISIT } from './mikafeData.js'

export const MIKAFE = {
  format: 'pit-dialog',
  v: 1,
  id: 'mikafe-pizza',
  title: 'Микафе',
  scene: { place: 'cafe', npc: 'mia', coach: 'pit', pickup: 'pizzaBox', names: MIKAFE_NAMES, brief: { ru: RU_BRIEF } },
  texts: MIKAFE_TEXTS,
  wish: { intents: ['both'], ...MIKAFE_ORDER },
  outro: MIKAFE_OUTRO,
  target: { phrase: TARGET, ru: 'Я пытаюсь угодить обоим', words: ['pizza', 'large', 'friends', 'cheese', 'pepperoni', 'cola', 'juice', 'dessert', 'cake', 'trying', 'please'] },
  start: 'order',
  side: { thanks: [{ text: 'Of course.', ru: 'Разумеется.' }] },
  turns: [
    {
      id: 'order', label: 'про заказ', role: 'warmup', visual: { kind: 'menu', items: ['pizza', 'drink', 'dessert'] },
      ask: [{ text: 'Welcome to Mikafe. The best cafe in town, obviously. What would you like?', ru: 'Добро пожаловать в Микафе. Лучшее кафе в городе, разумеется. Что вы хотите?' }],
      rephrase: [{ text: 'A pizza, I suppose? What can I get you?', ru: 'Пиццу, полагаю? Что вам принести?' }],
      reprompt: [{ text: 'Sorry? What would you like? A pizza?', ru: 'Простите? Что вы хотите? Пиццу?' }],
      pick: [{ text: 'Let me guess. A pizza.', ru: 'Дайте угадаю. Пиццу.' }],
      intents: [{
        id: 'pizza', say: '(i would like|i want|can i have)? (a)? pizza (please)?', ideal: 'a pizza please',
        react: [{ text: 'A pizza. Excellent choice, of course.', ru: 'Пицца. Отличный выбор, разумеется.' }],
        recast: [{ text: 'A pizza. Of course.', ru: 'Пиццу. Разумеется.' }],
      }],
      next: 'size',
    },
    {
      id: 'size', label: 'про размер', role: 'choice', visual: { kind: 'sizes', items: ['small', 'large'] },
      ask: [{ text: 'Small or large?', ru: 'Маленькую или большую?' }],
      rephrase: [{ text: 'One pizza. Small or large? You cannot have both.', ru: 'Одна пицца. Маленькая или большая? Обе сразу нельзя.' }],
      reprompt: [{ text: 'Sorry? Small or large?', ru: 'Простите? Маленькую или большую?' }],
      pick: [{ text: 'I will choose for you. Large.', ru: 'Я выберу за вас. Большую.' }], pickIntent: 'large',
      intents: [
        { id: 'large', say: '(a)? (large|big) (one)? (please)?', react: [{ text: 'A large one. Naturally.', ru: 'Большую. Естественно.' }] },
        { id: 'small', say: '(a)? small (one)? (please)?', react: [{ text: 'A small one. How modest.', ru: 'Маленькую. Как скромно.' }] },
        // необязательная ветка: слово «both» из целевой фразы звучит отдельно, как обычное слово, ещё до целевого хода
        { id: 'bothsizes', say: ['both (please)?', 'small and large (please)?'], retry: true, react: [{ text: 'Both? Small and large? How funny. One pizza. Small or large?', ru: 'Обе? Маленькую и большую? Как смешно. Одна пицца. Маленькая или большая?' }] },
      ],
      next: 'taste',
    },
    {
      id: 'taste', label: 'про вкус', role: 'choice', visual: { kind: 'halves', items: ['cheese', 'pepperoni'] }, pickIntent: 'both',
      ask: [{ text: 'And the pizza? Cheese or pepperoni?', ru: 'А пицца? Сырная или пепперони?' }],
      rephrase: [{ text: 'Your friend Anna likes cheese, yes? And Tom likes pepperoni?', ru: 'Ваша подруга Аня любит сыр, да? А Том любит пепперони?' }],
      reprompt: [{ text: 'Sorry? Cheese or pepperoni?', ru: 'Простите? Сырная или пепперони?' }],
      pick: [{ text: 'Let me guess. Half and half.', ru: 'Дайте угадаю. Пополам.' }],
      intents: [
        { id: 'both', say: ['(half and half|both) (please)?', '(cheese and pepperoni|pepperoni and cheese) (please)?'], react: [{ text: 'Half and half? Hmm.', ru: 'Пополам? Хм.' }] },
        { id: 'cheese', say: '(i like)? cheese (please)?', retry: true, react: [{ text: 'Only cheese? And Tom? He likes pepperoni.', ru: 'Только сыр? А Том? Он любит пепперони.' }] },
        { id: 'pepperoni', say: '(i like)? pepperoni (please)?', retry: true, react: [{ text: 'Only pepperoni? And Anna? She likes cheese.', ru: 'Только пепперони? А Аня? Она любит сыр.' }] },
      ],
      next: 'both',
    },
    {
      // Целевой ход. Мия советует своё — естественный ответ ученика: объяснить, зачем ему пополам. Цель за него она не произносит:
      // на «нет» и на ответ по смыслу подталкивает, на почти верную форму сначала переспрашивает (nearPrompt), верную форму говорит вторым шагом (nearRecast).
      id: 'both', label: 'про твою фразу', role: 'target', visual: { kind: 'halves', items: ['half and half'] },
      ask: [{ text: 'Darling, pepperoni is our best pizza. Why not just pepperoni?', ru: 'Дорогуша, пепперони у нас лучшая. Почему не просто пепперони?' }],
      rephrase: [{ text: 'Why two halves? Why not one good pizza?', ru: 'Зачем две половинки? Почему не одну хорошую пиццу?' }],
      reprompt: [{ text: 'Sorry? Why half and half?', ru: 'Простите? Почему пополам?' }],
      intents: [
        { id: 'target', say: "(no)? i'm trying to please both", ideal: TARGET, target: true, react: [{ text: 'How sweet. Half and half, then.', ru: 'Как мило. Тогда пополам.' }], ...NEAR },
        { id: 'friends', say: ['(because)? my friends like (both|different pizza)', '(it is)? for my friends', '(because of)? my friends'], retry: true,
          react: [{ text: 'For your friends? So you are trying to do what?', ru: 'Для друзей? Так что вы пытаетесь сделать?' }] },
        { id: 'justno', say: 'no (thanks|thank you)?', retry: true, react: [{ text: 'No? Tell me why.', ru: 'Нет? Скажите почему.' }] },
      ],
      next: 'drink',
    },
    {
      id: 'drink', label: 'про напиток', role: 'choice', visual: { kind: 'cups', items: ['cola', 'juice'] },
      ask: [{ text: 'And to drink? I am trying a new juice today. Cola or juice?', ru: 'А пить? Я сегодня пробую новый сок. Колу или сок?' }],
      reprompt: [{ text: 'Sorry? Cola or juice?', ru: 'Простите? Колу или сок?' }],
      pick: [{ text: 'I will choose for you. Juice.', ru: 'Я выберу за вас. Сок.' }], pickIntent: 'juice',
      intents: [
        { id: 'cola', say: '(a)? cola (please)?', react: [{ text: 'Cola. Fine.', ru: 'Кола. Ладно.' }] },
        { id: 'juice', say: '(a)? juice (please)?', react: [{ text: 'Juice. How healthy of you.', ru: 'Сок. Как полезно с вашей стороны.' }] },
      ],
      next: 'dessert',
    },
    {
      // Перенос: рамка «I'm trying to…» как вежливый отказ. Обязателен на любом пути: «нет» ведёт к «почему нет?», «да» — к большому счёту (с собой только 20 долларов), где та же рамка — единственный ответ, который двигает сцену.
      id: 'dessert', label: 'про десерт', role: 'transfer', visual: { kind: 'cake', items: ['cake'] },
      ask: [{ text: 'Dessert? My chocolate cake is famous.', ru: 'Десерт? Мой шоколадный торт знаменит.' }],
      rephrase: [{ text: 'A piece of chocolate cake? Yes or no?', ru: 'Кусочек шоколадного торта? Да или нет?' }],
      reprompt: [{ text: 'Sorry? Dessert? A chocolate cake?', ru: 'Простите? Десерт? Шоколадный торт?' }],
      intents: [
        { id: 'reason', say: SAY_REASON, fillers: FILL, transfer: true, react: [{ text: 'I see. Your loss.', ru: 'Понятно. Вам же хуже.' }], next: 'recall' },
        { id: 'plainno', say: 'no (thanks|thank you)?', react: [{ text: 'No?', ru: 'Нет?' }], next: 'why' },
        { id: 'cake', say: ['(yes|yeah|sure|okay) (please)?', '(a)? (chocolate)? cake (please)?'], react: [{ text: 'One cake. A wise choice.', ru: 'Один торт. Мудрый выбор.' }], next: 'bigbill' },
      ],
    },
    {
      id: 'why', label: 'про отказ', role: 'transfer', visual: { kind: 'reasons', items: ['save money', 'eat healthy'] }, // слова для переноса показаны карточками: рамку «I'm trying to…» ученик достаёт сам, содержание может взять с экрана
      ask: [{ text: 'Nobody says no to my cake. Why not?', ru: 'Моему торту никто не отказывает. Почему нет?' }],
      reprompt: [{ text: 'Why not? Is it the price?', ru: 'Почему нет? Дело в цене?' }],
      intents: [
        { id: 'reason', say: SAY_REASON, fillers: FILL, transfer: true, react: [{ text: 'I see. Your loss.', ru: 'Понятно. Вам же хуже.' }], next: 'recall' },
        { id: 'dont', say: 'i do not (want|like) (it)?', retry: true, react: [{ text: 'You do not want it? So you are trying to do what?', ru: 'Не хотите? Так что вы пытаетесь сделать?' }] },
      ],
    },
    {
      id: 'bigbill', label: 'про большой счёт', role: 'transfer', visual: { kind: 'reasons', items: ['30', 'save money'] },
      ask: [{ text: 'With the cake that is thirty dollars. Still want the cake?', ru: 'С тортом выходит тридцать долларов. Всё ещё хотите торт?' }],
      reprompt: [{ text: 'Sorry? Cake or no cake?', ru: 'Простите? Торт или без торта?' }],
      intents: [
        { id: 'reason', say: SAY_REASON, fillers: FILL, transfer: true, react: [{ text: 'No cake, then. Smart.', ru: 'Значит, без торта. Разумно.' }], next: 'recall' },
        { id: 'sure', say: ['(yes|yeah|sure) (i am|please)?', '(it is|that is) (fine|okay)'], retry: true, react: [{ text: 'Thirty dollars, darling. Do you have thirty? Think again.', ru: 'Тридцать долларов, дорогуша. У вас есть тридцать? Подумайте ещё.' }] },
        { id: 'nocake', say: 'no (cake)? (thanks|thank you)?', retry: true, react: [{ text: 'No cake? Tell me why.', ru: 'Без торта? Скажите почему.' }] },
      ],
    },
    {
      // Возврат: фраза звучит второй раз перед прощанием. Мия называет только начало рамки — остальное ученик достаёт сам
      id: 'recall', label: 'про фразу ещё раз', role: 'target', visual: { kind: 'halves', items: ['half and half'] },
      ask: [{ text: 'One last thing. Half and half for your friends. What are you trying to do, again?', ru: 'И последнее. Пополам для друзей. Напомните, что вы пытаетесь сделать?' }],
      rephrase: [{ text: 'Anna, Tom, two halves. You are trying to do what?', ru: 'Аня, Том, две половинки. Вы пытаетесь сделать что?' }],
      reprompt: [{ text: 'Sorry? What are you trying to do?', ru: 'Простите? Что вы пытаетесь сделать?' }],
      intents: [
        { id: 'target', say: "i'm trying to please both", ideal: TARGET, target: true, react: [{ text: 'Good luck with that.', ru: 'Удачи вам с этим.' }], ...NEAR },
        { id: 'friends', say: ['(it is)? for my friends', '(because of)? my friends'], retry: true, react: [{ text: 'Yes, your friends. And you are trying to do what?', ru: 'Да, ваши друзья. И что вы пытаетесь сделать?' }] },
      ],
      next: 'bill',
    },
    {
      id: 'bill', label: 'про счёт', role: 'close', visual: { kind: 'bill', items: ['20'] },
      ask: [{ text: 'That is twenty dollars. You are welcome.', ru: 'С вас двадцать долларов. Не благодарите.' }],
      pick: [{ text: 'No thanks? Fine.', ru: 'Без спасибо? Ладно.' }],
      intents: [{ id: 'thanks', say: '(thanks|thank you) (very much)?', react: [{ text: 'See you soon. Everybody comes back.', ru: 'До скорой встречи. Все возвращаются.' }] }],
      next: 'end',
    },
  ],
  // Второй визит (через два дня, revisit/dialogRevisit.js): та же сцена и та же фраза, новое содержание — напитки родителям. Короче первого: выбор → цель → перенос → счёт.
  revisit: {
    ...MIKAFE_REVISIT,
    brief: { ru: 'Сегодня берёшь напитки родителям: мама любит чай, папа кофе. Сладкое они не едят' },
    start: 'drinks',
    turns: [
      {
        id: 'drinks', label: 'про напитки', role: 'choice', visual: { kind: 'cups', items: ['tea', 'coffee'] }, pickIntent: 'both',
        ask: [{ text: 'You again. I knew it. Drinks for your parents? Tea or coffee?', ru: 'Снова вы. Я так и знала. Напитки для родителей? Чай или кофе?' }],
        rephrase: [{ text: 'Your mom likes tea, yes? And your dad likes coffee?', ru: 'Мама любит чай, да? А папа любит кофе?' }],
        reprompt: [{ text: 'Sorry? Tea or coffee?', ru: 'Простите? Чай или кофе?' }],
        pick: [{ text: 'Let me guess. Tea and coffee.', ru: 'Дайте угадаю. Чай и кофе.' }],
        intents: [
          { id: 'both', say: ['both (please)?', '(tea and coffee|coffee and tea) (please)?'], react: [{ text: 'Tea and coffee? Hmm.', ru: 'Чай и кофе? Хм.' }] },
          { id: 'tea', say: '(a)? tea (please)?', retry: true, react: [{ text: 'Only tea? And your dad? He likes coffee.', ru: 'Только чай? А папа? Он любит кофе.' }] },
          { id: 'coffee', say: '(a)? coffee (please)?', retry: true, react: [{ text: 'Only coffee? And your mom? She likes tea.', ru: 'Только кофе? А мама? Она любит чай.' }] },
        ],
        next: 'both2',
      },
      {
        id: 'both2', label: 'про твою фразу', role: 'target', visual: { kind: 'cups', items: ['tea', 'coffee'] },
        ask: [{ text: 'Darling, my tea is the best in town. Why not just tea?', ru: 'Дорогуша, мой чай лучший в городе. Почему не просто чай?' }],
        rephrase: [{ text: 'Why tea and coffee? Why not one good drink?', ru: 'Зачем и чай, и кофе? Почему не один хороший напиток?' }],
        reprompt: [{ text: 'Sorry? Why two drinks?', ru: 'Простите? Почему два напитка?' }],
        intents: [
          { id: 'target', say: "(no)? i'm trying to please both", ideal: TARGET, target: true, react: [{ text: 'How sweet. Tea and coffee, then.', ru: 'Как мило. Тогда чай и кофе.' }], ...NEAR },
          { id: 'parents', say: ['(because)? my parents like (both|different drinks)', '(it is)? for my parents', '(because of)? my parents'], retry: true,
            react: [{ text: 'For your parents? So you are trying to do what?', ru: 'Для родителей? Так что вы пытаетесь сделать?' }] },
          { id: 'justno', say: 'no (thanks|thank you)?', retry: true, react: [{ text: 'No? Tell me why.', ru: 'Нет? Скажите почему.' }] },
        ],
        next: 'bigcake',
      },
      {
        id: 'bigcake', label: 'про торт', role: 'transfer', visual: { kind: 'reasons', items: ['cake', 'eat healthy', 'save money'] },
        ask: [{ text: 'I am trying a new cake today. A cake for the table, yes?', ru: 'Я сегодня пробую новый торт. Торт на стол, да?' }],
        rephrase: [{ text: 'A big chocolate cake? Yes or no?', ru: 'Большой шоколадный торт? Да или нет?' }],
        reprompt: [{ text: 'Sorry? A cake for the table?', ru: 'Простите? Торт на стол?' }],
        intents: [
          { id: 'reason2', say: SAY_REASON, fillers: FILL, transfer: true, react: [{ text: 'I see. Your loss.', ru: 'Понятно. Вам же хуже.' }], next: 'bye' },
          { id: 'plainno', say: 'no (thanks|thank you)?', retry: true, react: [{ text: 'Nobody says no to my cake. Tell me why.', ru: 'Моему торту никто не отказывает. Скажите почему.' }] },
          { id: 'cake', say: ['(yes|yeah|sure|okay) (please)?', '(a)? (big)? cake (please)?'], retry: true, react: [{ text: 'A cake? But your parents do not eat sugar. Think again.', ru: 'Торт? Но ваши родители не едят сладкое. Подумайте ещё.' }] },
        ],
      },
      {
        id: 'bye', label: 'про счёт', role: 'close', visual: { kind: 'bill', items: ['12'] },
        ask: [{ text: 'That is twelve dollars. Say hello to your parents. From me.', ru: 'С вас двенадцать долларов. Передайте привет родителям. От меня.' }],
        pick: [{ text: 'No thanks? Fine.', ru: 'Без спасибо? Ладно.' }],
        intents: [{ id: 'thanks', say: '(thanks|thank you) (very much)?', react: [{ text: 'See you soon. Everybody comes back.', ru: 'До скорой встречи. Все возвращаются.' }] }],
        next: 'end',
      },
    ],
  },
}
