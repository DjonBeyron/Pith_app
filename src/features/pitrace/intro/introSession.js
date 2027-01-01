// Ход одной открытой игры-знакомства (чистая логика слоя IntroOverlay.jsx, без React): что считать сыгранной игрой, что — брошенной, и кому что сообщить.
//  • start() — тап «Начать»: шаг «играет» (introApi.introPlaying), прежний счёт забыт (вторая игра после брошенной не берёт счёт первой);
//  • result({ res, tap, ru }) — игра дошла до итога (introFinish.onIntroResult): итог (introOutcome) собран и записан — шаг «сыграно» (introApi.introPlayed);
//  • said() — Пит договорил реплику итога: onSaid(outcome) один раз за игру (без счёта — ничего);
//  • gameDone() — модуль игры закрыл сцену: со счётом — onDone(outcome); без счёта игру бросили — introApi.introAborted (следующая начнётся заново) и onClose({ started: true, aborted: true });
//  • close() — крестик слоя: onClose({ started, aborted: false }).
// handlers() отдаёт свежие колбэки на момент события (слой держит их в ref).
import { introOutcome } from './introOutcome.js'

export function createIntroSession({ api, ladder = () => [], handlers = () => ({}), log = () => {}, hud = () => 0 }) { // hud() — показание счётчика XP игры на момент итога
  let outcome = null, started = false, told = false
  const passed = new Set() // слова, на которые ученик ответил «не знаю» (introPass.js)
  return {
    start() { started = true; outcome = null; told = false; passed.clear(); api.introPlaying() },
    pass(word) { if (started && word) passed.add(String(word).toLowerCase()) },
    result({ res, tap, ru }) {
      if (!started) return null
      outcome = introOutcome(res, ladder(), { tap, ru, hud: hud(), passed })
      log(`[intro] игра сыграна: режим ${outcome.mode}, ошибок ${outcome.mistakes.length} из ${outcome.words.length}, на счётчике ${outcome.xp} XP`)
      api.introPlayed(outcome)
      return outcome
    },
    said() { if (!outcome || told) return; told = true; handlers().onSaid?.(outcome) },
    gameDone() {
      if (outcome) { handlers().onDone?.(outcome); return }
      api.introAborted(); log('[intro] игра брошена до итога — следующая начнётся заново')
      handlers().onClose?.({ started: true, aborted: true })
    },
    close() { handlers().onClose?.({ started, aborted: false }) },
    outcome: () => outcome,
  }
}
