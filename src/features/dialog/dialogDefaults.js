// Русские переводы стандартных реплик Мии (их задаёт не автор, а движок; подколки Пита уже по-русски, перевода не требуют): нужны «Разбору» (админу виден перевод каждой
// реплики), в плеере ученику не показываются. Тексты — те же константы, что у режиссёра и подсказок (dialogDirector.SIDE_REACT / FALLBACK_LINES, dialogHints.TEASE).
import { SIDE_REACT, FALLBACK_LINES } from './engine/dialogDirector.js'
import { TEASE } from './engine/dialogHints.js'

/** Первое сообщение Пита в мини-чате сцены (висит у аватара в начале и открывает историю): «если нужна помощь — пиши» */
export const PIT_GREETING = 'Нужна помощь? Пиши мне'

/** Ученик ткнул пальцем в картинку варианта (пицца, кола…): картинки — не кнопки, отвечают голосом. Пит говорит это в мини-чате, бесплатно */
export const PIT_POKE = 'Не тыкай пальцем — скажи ей, что нужно'
export const PIT_SORRY_TIP = 'Не расслышал Мию? Скажи ей «Sorry?», она повторит медленнее'
export const PIT_WORD_TIP = 'Не понимаешь слово Мии? Нажми на него, покажу перевод'
export const pitPoke = dialog => (typeof dialog?.pit?.poke === 'string' && dialog.pit.poke.trim()) || PIT_POKE

/** Приветствие мини-чата этого диалога: своё (dialog.pit.hello) или стандартное */
export const pitHello = dialog => (typeof dialog?.pit?.hello === 'string' && dialog.pit.hello.trim()) || PIT_GREETING

const RU = {
  'Great!': 'Отлично!',
  'No problem.': 'Без проблем.',
  'Take your time.': 'Не торопись.',
  'You are welcome!': 'Пожалуйста!',
  'Sorry, I did not catch that.': 'Извини, я не расслышала.',
  'No worries, let us move on.': 'Ничего страшного, пойдём дальше.',
  'Almost! Can you say that again?': 'Почти! Можешь сказать ещё раз?',
  'Okay, let me choose for you.': 'Ладно, я выберу за тебя.',
}

/** Перевод стандартной реплики движка или null */
export const ruOfDefault = text => RU[String(text ?? '').trim()] ?? null

/** Все стандартные реплики Мии: [{ text, ru }] */
export const defaultMiaLines = () => [...Object.values(SIDE_REACT), ...Object.values(FALLBACK_LINES)].map(text => ({ text, ru: ruOfDefault(text) }))

/** Подколки Пита по ступеням: { 1: [{ text, ru }], 2: …, 3: …, pick: … } */
export const defaultPitLines = () => Object.fromEntries(Object.entries(TEASE).map(([k, list]) => [k, list.map(text => ({ text, ru: ruOfDefault(text) }))]))
