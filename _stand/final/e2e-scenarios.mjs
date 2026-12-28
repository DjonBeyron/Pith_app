// Сценарии сквозного прогона (e2e-run.mjs). run(api): api.drive(plan, { stop }) ведёт экран, дальше — проверки. breakfast — короткий пробный финал (два шага репетиции), parts — «Микафе».
import assert from 'node:assert/strict'
import { straight, finished, visibility } from './e2e-checks.mjs'
import { sleep } from './e2e-driver.mjs'
import { breaks } from './e2e-breaks.mjs'

const pillsFirst = v => (v.hints === v.turn ? 'good' : 'wait') // молчим, пока не покажут пилюли

export const SCENARIOS = [
  { name: 'идеальный проход «Микафе» с репетицией', d: 'parts', run: straight() },
  { name: '«сразу в кафе»', run: straight({}, { skipLesson: true }) },
  { name: 'все ответы по пилюлям (после молчания)', run: straight({ stars: 2 }, { cafe: pillsFirst }) },
  { name: 'неверный ответ, молчание в репетиции и кафе', run: straight({ stars: 2 }, { lessonSilent: true, cafe: (v, n) => (n === 0 ? 'junk' : pillsFirst(v)) }) },
  ...breaks,
  { name: 'сбой сети при начислениях → «Повторить»', fail: { complete_lesson: 1 }, run: retried() },
  { name: 'таймаут начислений → «Повторить»', hang: { complete_lesson: 1 }, run: retried() },
  {
    name: 'гость', guest: true, run: async api => {
      const v = await api.drive({ skipLesson: true })
      await finished(api, v, { awards: {} })
    },
  },
  { name: 'визит 2 (вторая сцена)', d: 'easy', visit: 2, run: straight({ awards: { dialog_visit_done: 1, save_lesson_stars: 1 } }, { skipLesson: true }) },
  { name: 'визит 3 (первый сценарий снова)', d: 'easy', visit: 3, run: straight({ awards: { dialog_visit_done: 1, save_lesson_stars: 1 } }, { skipLesson: true }) },
  { name: 'последний кружок не запускают → «Итог»', run: straight({}, { skipLesson: true, skipLastCircle: true }) },
  {
    name: 'голосовое «вернулись» не слушают → 20 с → разбор', run: async api => {
      const at = {}
      const v = await api.drive({ skipLesson: true, onStage: (_p, st) => { at[st] ??= Date.now() } })
      await finished(api, v)
      const sec = (at['итог'] - at['разбор']) / 1000
      assert.ok(sec > 20, `разбор ушёл за ${sec} с — голосовое не подождали`)
    },
  },
  {
    name: 'сворачивание вкладки на каждом этапе', run: straight({}, {
      onStage: async page => {
        await sleep(700)
        await visibility(page, 'hidden'); await sleep(600); await visibility(page, 'visible')
      },
    }),
  },
  { name: 'двойные касания по всем кнопкам', run: straight({}, { double: true }) },
  { name: 'отказ микрофона', micDenied: true, run: straight() },
  { name: 'CPU 4×: идеальный проход «Микафе»', d: 'parts', cpu: 4, run: straight() },
  { name: 'финал «Завтрак»: собеседник Пит, без предмета', npc: 'pit', run: straight() },
  { // три неудачи на фразе (режим без частей): образец встаёт пилюлей, сцена ждёт ответа; звезда за фразу не горит
    name: 'образец Пита после трёх неудач («Микафе» для новичка)', d: 'easy', run: straight({ stars: 2 }, { skipLesson: true, cafe: (v, n) => (v.turn === 'both' && n < 3 ? 'junk' : v.turn === 'both' && v.hints !== v.turn ? 'wait' : 'good') }),
  },
]

/** Начисления не дошли: предупреждение, повтор, потом «пройдено» один раз */
function retried() {
  return async api => {
    let warned = 0, unpaid = null
    const v = await api.drive({ skipLesson: true, onSummary: async (_p, view) => { if (view.summary.warn) { warned++; unpaid ??= await api.checkpoint() } } })
    assert.ok(warned > 0, 'предупреждения «начисления не дошли» не было')
    assert.ok(unpaid?.unpaid?.args, 'пока начисления не дошли, чекпойнт unpaid не лежит')
    assert.equal(api.awards().complete_lesson, 2, JSON.stringify(api.awards()))
    await finished(api, v, { awards: null })
  }
}