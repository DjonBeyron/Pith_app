// Знакомство в ленте (версия 2, решения владельца 2026-12-30) — чистая часть без React.
//  • слайд Пита — обычный слайд ленты (псевдо-модуль, как пост: postFeedMix.postModule): встаёт СРАЗУ ПОСЛЕ третьего просмотренного
//    ролика (после того, на котором человек сейчас, — лента под пальцем не прыгает) и остаётся в круге до конца знакомства;
//  • первые три ролика новичка — по одной подсказке на слайд, по нарастающей: листай → открой фразу → тапни слово.
//    Нового функционала нет: фраза под шариками и перевод слова по тапу — обычная лента.
import { INTRO_TEXTS } from '../../../shared/lib/intro/introTexts.js'

export const INTRO_SLIDE_ID = 'intro:pit'
export const SLIDES_BEFORE = 3 // столько роликов новичок смотрит до слайда Пита

/** Слайд Пита как элемент ленты; slide — { variant, onShown, onPlay, onLater, onPassed } (useIntroFlow().feed.slide) */
export const introModule = slide => ({ id: INTRO_SLIDE_ID, isIntro: true, intro: slide, title: '', titleTranslation: '', wordTranslations: [], lessonIds: [], saveCount: 0, repostCount: 0 })

/** Список ленты со слайдом Пита после ролика anchorId; якоря нет в списке (фильтр, пересборка) — слайд встаёт четвёртым */
export function withIntroSlide(list, anchorId, mod) {
  const items = Array.isArray(list) ? list : []
  if (!mod || !anchorId || !items.length) return items
  const at = items.findIndex(m => m.id === anchorId)
  const i = at >= 0 ? at + 1 : Math.min(SLIDES_BEFORE, items.length)
  return [...items.slice(0, i), mod, ...items.slice(i)]
}

/** Подсказка на n-м (с нуля) просмотренном ролике новичка; opened — фраза на слайде уже открыта. Нет подсказки — null */
export function coachText(n, opened = false) {
  if (!(n >= 0 && n < INTRO_TEXTS.coach.length)) return null
  if (n === 1 && opened) return null // фразу открыл — подсказка «тапни по шарикам» сделала своё дело
  if (n === 2 && !opened) return INTRO_TEXTS.coachOpenFirst
  return INTRO_TEXTS.coach[n]
}

/** Реплика и кнопки слайда Пита по варианту: 'invite' | 'again' | 'later' */
export function slideView(variant) {
  if (variant === 'later') return { text: INTRO_TEXTS.declined, main: INTRO_TEXTS.playNow, link: null }
  return { text: variant === 'again' ? INTRO_TEXTS.inviteAgain : INTRO_TEXTS.invite, main: INTRO_TEXTS.play, link: INTRO_TEXTS.later }
}
