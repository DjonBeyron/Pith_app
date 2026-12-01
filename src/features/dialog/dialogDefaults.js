// Русские переводы реплик, которые диалогу задают не автор, а движок (реплики Мии по умолчанию и подколки Пита по ступеням): нужны «Разбору» (админу виден перевод каждой
// реплики), в плеере ученику не показываются. Тексты — те же константы, что у режиссёра и подсказок (dialogDirector.SIDE_REACT / FALLBACK_LINES, dialogHints.TEASE).
import { SIDE_REACT, FALLBACK_LINES } from './engine/dialogDirector.js'
import { TEASE } from './engine/dialogHints.js'

/** Первое сообщение Пита в мини-чате сцены (висит у аватара в начале и открывает историю): «если нужна помощь — пиши» */
export const PIT_GREETING = 'Need help? Just text me!'

const RU = {
  'Need help? Just text me!': 'Нужна помощь? Просто напиши мне!',
  'Great!': 'Отлично!',
  'No problem.': 'Без проблем.',
  'Take your time.': 'Не торопись.',
  'You are welcome!': 'Пожалуйста!',
  'Sorry, I did not catch that.': 'Извини, я не расслышала.',
  'No worries, let us move on.': 'Ничего страшного, пойдём дальше.',
  'Hint already? Okay okay, start with': 'Уже подсказка? Ладно-ладно, начни с…',
  'Need a hand? Fine, it starts like this': 'Нужна помощь? Ладно, начинается так…',
  'I got you, begin with': 'Я с тобой, начни с…',
  'Almost there, it goes like this': 'Почти, звучит так…',
  'Okay, a little more help, fill in the blank': 'Ладно, ещё помощь: заполни пропуск',
  'So close, finish this one': 'Совсем рядом, закончи это…',
  'Fine, I will carry you, say it with me': 'Ладно, вытащу тебя, говори со мной',
  'Okay, together this time': 'Хорошо, на этот раз вместе',
  'Listen first, then say it after me': 'Сначала послушай, потом повтори за мной',
  'Easy one, just pick one': 'Лёгкий вопрос, просто выбери',
  'No stress, choose one': 'Без стресса, выбери одно',
  'Come on, you got this one': 'Давай, ты справишься',
}

/** Перевод стандартной реплики движка или null */
export const ruOfDefault = text => RU[String(text ?? '').trim()] ?? null

/** Все стандартные реплики Мии: [{ text, ru }] */
export const defaultMiaLines = () => [...Object.values(SIDE_REACT), ...Object.values(FALLBACK_LINES)].map(text => ({ text, ru: ruOfDefault(text) }))

/** Подколки Пита по ступеням: { 1: [{ text, ru }], 2: …, 3: …, pick: … } */
export const defaultPitLines = () => Object.fromEntries(Object.entries(TEASE).map(([k, list]) => [k, list.map(text => ({ text, ru: ruOfDefault(text) }))]))
