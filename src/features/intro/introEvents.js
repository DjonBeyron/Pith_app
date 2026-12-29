// Мелочи «знакомства» для остального приложения:
//  • requestIntro() — просьба запустить знакомство вручную (строка в настройках, IntroManualRow.jsx): оболочка (useIntroFlow)
//    откроет ленту и слой игры. Событие окна — по образцу shared/lib/openModuleEvent.js;
//  • trackIntro(step, props) — событие журнала intro_game (миграция 20261228130000_intro_state.sql):
//    step: offered | declined | started | aborted | played | done; props плоские (again, manual, mode, words, mistakes, seeded).
import { track } from '../../shared/lib/analytics/track.js'
import { INTRO_GAME } from '../../shared/lib/analytics/eventNames.js'

const EVENT = 'pithy:intro-open'

export function requestIntro() {
  window.dispatchEvent(new CustomEvent(EVENT))
}

export function onRequestIntro(fn) {
  const h = () => fn()
  window.addEventListener(EVENT, h)
  return () => window.removeEventListener(EVENT, h)
}

export const trackIntro = (step, props = {}) => track(INTRO_GAME, { step, ...props })
