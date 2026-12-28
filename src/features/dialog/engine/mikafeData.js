// Тексты и правила образца «Микафе», которые раньше были зашиты в общий код (по id диалога). Образцы (mikafe*.js) берут их отсюда явно, а сохранённые копии старого формата
// получают их при чтении (data/migrateDialog.js). Только данные.
const TWO = ['both', 'both-too', 'half-yes']

export const MIKAFE_TEXTS = {
  hello: ['модуль почти позади, круто справляешься', 'захотелось пиццы? давай попробуем заказать её на английском, как в жизни'],
  task: 'В общем, нужно сгонять в кафе и заказать мне большую пиццу с двумя начинками',
  starsMissed: 'заказ не совсем тот',
  starsExtra: 'в заказе есть лишнее',
}
export const MIKAFE_NAMES = { place: { sign: 'MIKAFE' } }
/** Что в заказе не так и как назвать принесённое (ui/dialogOrderText.js) */
export const MIKAFE_ORDER = {
  misses: [
    { cases: [{ got: 'small', text: 'пицца маленькая, а я хотел большую' }] },
    { unless: TWO, cases: [{ got: 'cheese', text: 'в ней только сыр, а я мечтал о двух начинках' }, { got: 'pepperoni', text: 'в ней только пепперони, а я мечтал о двух начинках' }, { got: 'half-no', text: 'в ней одна начинка, а я мечтал о двух начинках' }] },
  ],
  item: { name: 'пицца', before: [{ got: ['large'], text: 'большая ' }], after: [{ got: TWO, text: ' с двумя начинками' }] },
  doneExtra: 'Спасибо, {заказ} на месте 🍕',
}
export const MIKAFE_INTENTS = TWO
export const MIKAFE_OUTRO = { wishDone: 'Ура, {заказ}, всё как я просил! Спасибо тебе 🍕', wishMissed: 'Спасибо за пиццу 🍕 Только {что}, эх.' }
/** Второй визит образца — напитки родителям */
export const MIKAFE_REVISIT = {
  wish: { intents: ['both'] },
  outro: { wishDone: 'Ура, чай и кофе для родителей, всё как я просил! Спасибо тебе ☕', wishMissed: 'Спасибо за напитки ☕ Только это не совсем то, что я просил, эх.' },
}
