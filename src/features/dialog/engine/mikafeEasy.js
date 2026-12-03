// «Микафе» для новичка (словарь 100–150 слов) — образец финала по своду правил (rules/finalRules.js, свод v2). Отличия от полного эталона формата (mikafeSample.js, фикстура тестов):
//  • первый ход нельзя провалить (Hi! → Hi), дальше вопросы «да / нет» и «или-или»; вопрос Мии — последняя фраза не длиннее пяти слов, словами модуля и картинок;
//  • Мия остаётся живым человеком за стойкой: не переводит, не оценивает; не поняла — говорит проще и называет варианты; на третий раз выбирает сама;
//  • путь короткий: приветствие → заказ → размер → вкус → ЦЕЛЕВАЯ ФРАЗА → десерт (перенос рамки «I'm trying to…») → счёт;
//  • шпаргалка (cheat) — её Пит даёт в чате до сцены. Второй визит — тот же, что у эталона.
import { MIKAFE } from './mikafeSample.js'

const TARGET = "I'm trying to please both"
const FILL = ['save money', 'eat less sugar', 'eat healthy', 'lose weight']
const SAY_REASON = "(no)? (thanks|thank you)? i'm trying to **"
const NEAR = { nearPrompt: [{ text: 'Sorry, you are trying to what?', ru: 'Простите, вы пытаетесь что?' }], nearRecast: [{ text: 'You are trying to please both, yes?', ru: 'Вы пытаетесь угодить обоим, да?' }] }
const REASON = { id: 'reason', say: SAY_REASON, fillers: FILL, transfer: true, react: [{ text: 'I see. No cake, then.', ru: 'Понятно. Тогда без торта.' }], next: 'bill' }

export const MIKAFE_EASY = {
  format: 'pit-dialog',
  v: 1,
  id: 'mikafe-pizza',
  title: 'Микафе',
  scene: { place: 'cafe', npc: 'mia', coach: 'pit', brief: { ru: 'Сегодня заказываешь пиццу друзьям: Аня любит сырную, Том пепперони. С собой 20 долларов' } },
  target: { phrase: TARGET, ru: 'Я пытаюсь угодить обоим', words: ['pizza', 'large', 'friends', 'cheese', 'pepperoni', 'cake', 'trying', 'please'] },
  cheat: [
    { text: 'a pizza, please', ru: 'пиццу, пожалуйста' },
    { text: 'half and half', ru: 'пополам' },
    { text: TARGET, ru: 'я пытаюсь угодить обоим' },
    { text: "I'm trying to save money", ru: 'я пытаюсь экономить' },
  ],
  start: 'hello',
  side: { thanks: [{ text: 'Of course.', ru: 'Разумеется.' }] },
  turns: [
    {
      id: 'hello', label: 'про приветствие', role: 'warmup', pickIntent: 'hi',
      ask: [{ text: 'Hi! Welcome to Mikafe.', ru: 'Привет! Добро пожаловать в Микафе.' }],
      rephrase: [{ text: 'Hello!', ru: 'Здравствуйте!' }],
      reprompt: [{ text: 'Hi! Say hello.', ru: 'Привет! Поздоровайтесь.' }],
      pick: [{ text: 'Okay. Hello to you.', ru: 'Ладно. И вам здравствуйте.' }],
      intents: [{ id: 'hi', say: ['(hi|hello|hey) (there|mia)?', 'good (morning|afternoon|evening)'], ideal: 'hi', react: [{ text: 'Nice to see you.', ru: 'Рада вас видеть.' }] }],
      next: 'order',
    },
    {
      id: 'order', label: 'про заказ', role: 'warmup', visual: { kind: 'menu', items: ['pizza'] }, pickIntent: 'pizza',
      ask: [{ text: 'A pizza for you?', ru: 'Вам пиццу?' }],
      rephrase: [{ text: 'Pizza? Yes or no?', ru: 'Пиццу? Да или нет?' }],
      reprompt: [{ text: 'Sorry? A pizza? Yes?', ru: 'Простите? Пиццу? Да?' }],
      pick: [{ text: 'Okay. A pizza.', ru: 'Хорошо. Пиццу.' }],
      intents: [
        { id: 'pizza', say: '(yes)? (i would like|i want|can i have)? (a)? pizza (please)?', ideal: 'a pizza please', react: [{ text: 'A pizza. Good choice.', ru: 'Пицца. Хороший выбор.' }] },
        { id: 'yes', say: '(yes|yeah|sure|okay) (please)?', react: [{ text: 'A pizza. Good choice.', ru: 'Пицца. Хороший выбор.' }] },
        { id: 'nopizza', say: 'no (thanks|thank you)?', retry: true, react: [{ text: 'No? We have only pizza. A pizza?', ru: 'Нет? У нас только пицца. Пиццу?' }] },
      ],
      next: 'size',
    },
    {
      id: 'size', label: 'про размер', role: 'choice', visual: { kind: 'sizes', items: ['small', 'large'] }, pickIntent: 'large',
      ask: [{ text: 'Small or large?', ru: 'Маленькую или большую?' }],
      rephrase: [{ text: 'One pizza. Small? Or large?', ru: 'Одна пицца. Маленькая? Или большая?' }],
      reprompt: [{ text: 'Sorry? Small or large?', ru: 'Простите? Маленькую или большую?' }],
      pick: [{ text: 'Okay. Large.', ru: 'Хорошо. Большую.' }],
      intents: [
        { id: 'large', say: '(a)? (large|big) (one)? (please)?', react: [{ text: 'Large. Of course.', ru: 'Большую. Конечно.' }] },
        { id: 'small', say: '(a)? small (one)? (please)?', react: [{ text: 'Small. Okay.', ru: 'Маленькую. Хорошо.' }] },
        { id: 'bothsizes', say: ['both (please)?', 'small and large (please)?'], retry: true, react: [{ text: 'Both? No, one pizza. Small or large?', ru: 'Обе? Нет, одна пицца. Маленькая или большая?' }] },
      ],
      next: 'taste',
    },
    {
      id: 'taste', label: 'про вкус', role: 'choice', visual: { kind: 'halves', items: ['cheese', 'pepperoni'] }, pickIntent: 'both',
      ask: [{ text: 'Cheese or pepperoni?', ru: 'Сырная или пепперони?' }],
      rephrase: [{ text: 'Anna likes cheese. Tom likes pepperoni. Cheese or pepperoni?', ru: 'Аня любит сыр. Том любит пепперони. Сырная или пепперони?' }],
      reprompt: [{ text: 'Sorry? Cheese? Pepperoni? Half and half?', ru: 'Простите? Сырная? Пепперони? Пополам?' }],
      pick: [{ text: 'Okay. Half and half.', ru: 'Хорошо. Пополам.' }],
      intents: [
        { id: 'both', say: ['(half and half|both) (please)?', '(cheese and pepperoni|pepperoni and cheese) (please)?'], ideal: 'half and half', react: [{ text: 'Half and half? Hmm.', ru: 'Пополам? Хм.' }] },
        { id: 'cheese', say: '(i like)? cheese (please)?', retry: true, react: [{ text: 'Only cheese? Tom likes pepperoni.', ru: 'Только сыр? Том любит пепперони.' }] },
        { id: 'pepperoni', say: '(i like)? pepperoni (please)?', retry: true, react: [{ text: 'Only pepperoni? Anna likes cheese.', ru: 'Только пепперони? Аня любит сыр.' }] },
      ],
      next: 'both',
    },
    {
      // Целевой ход: Мия советует своё, естественный ответ — объяснить, зачем пополам. Цель за ученика она не произносит
      id: 'both', label: 'про твою фразу', role: 'target', visual: { kind: 'halves', items: ['half and half'] },
      ask: [{ text: 'Pepperoni is the best. Why half and half?', ru: 'Пепперони лучшая. Зачем пополам?' }],
      rephrase: [{ text: 'Half and half. Why?', ru: 'Пополам. Почему?' }],
      reprompt: [{ text: 'Sorry? Why two halves?', ru: 'Простите? Зачем две половинки?' }],
      intents: [
        { id: 'target', say: "(no)? i'm trying to please both", ideal: TARGET, target: true, react: [{ text: 'How sweet. Half and half, then.', ru: 'Как мило. Тогда пополам.' }], ...NEAR },
        { id: 'friends', say: ['(because)? my friends like (both|different pizza)', '(it is)? for my friends', '(because of)? my friends'], retry: true, react: [{ text: 'For your friends? So you are trying to do what?', ru: 'Для друзей? Так что вы пытаетесь сделать?' }] },
        { id: 'justno', say: 'no (thanks|thank you)?', retry: true, react: [{ text: 'No? Tell me why.', ru: 'Нет? Скажите почему.' }] },
      ],
      next: 'dessert',
    },
    {
      // Перенос рамки «I'm trying to…»: вежливый отказ от торта. На «да» Мия называет цену с тортом (30, а с собой 20) — ученик сам приходит к отказу
      id: 'dessert', label: 'про десерт', role: 'transfer', visual: { kind: 'cake', items: ['cake'] },
      ask: [{ text: 'And a chocolate cake? Yes or no?', ru: 'И шоколадный торт? Да или нет?' }],
      rephrase: [{ text: 'A cake? Yes or no?', ru: 'Торт? Да или нет?' }],
      reprompt: [{ text: 'Sorry? Cake? Yes? No?', ru: 'Простите? Торт? Да? Нет?' }],
      intents: [
        REASON,
        { id: 'plainno', say: 'no (thanks|thank you)?', react: [{ text: 'No cake?', ru: 'Без торта?' }], next: 'why' },
        { id: 'cake', say: ['(yes|yeah|sure|okay) (please)?', '(a)? (chocolate)? cake (please)?'], retry: true, react: [{ text: 'With cake it is thirty dollars. Thirty! Cake? Yes or no?', ru: 'С тортом выйдет тридцать долларов. Тридцать! Торт? Да или нет?' }] },
      ],
    },
    {
      id: 'why', label: 'про отказ', role: 'transfer', visual: { kind: 'reasons', items: ['save money', 'eat healthy'] },
      ask: [{ text: 'My cake is good. Why not?', ru: 'Мой торт хорош. Почему нет?' }],
      reprompt: [{ text: 'Why not? Money? Sugar?', ru: 'Почему нет? Деньги? Сахар?' }],
      giveUp: [{ text: 'Okay, okay. No cake.', ru: 'Ладно, ладно. Без торта.' }],
      intents: [
        REASON,
        { id: 'dont', say: 'i do not (want|like) (it|cake)?', retry: true, react: [{ text: 'You do not want it? So you are trying to do what?', ru: 'Не хотите? Так что вы пытаетесь сделать?' }] },
      ],
      next: 'bill',
    },
    {
      id: 'bill', label: 'про счёт', role: 'close', visual: { kind: 'bill', items: ['20'] }, pickIntent: 'thanks',
      ask: [{ text: 'Twenty dollars, please.', ru: 'Двадцать долларов, пожалуйста.' }],
      pick: [{ text: 'Okay. Bye!', ru: 'Ладно. Пока!' }],
      intents: [{ id: 'thanks', say: ['(okay)? (thanks|thank you) (very much)?', '(bye|goodbye)'], ideal: 'thank you', react: [{ text: 'Thank you. See you soon!', ru: 'Спасибо. До скорой встречи!' }] }],
      next: 'end',
    },
  ],
  revisit: MIKAFE.revisit,
}
