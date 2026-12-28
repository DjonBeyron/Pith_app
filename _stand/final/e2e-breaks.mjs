// Сценарии с выходами: пауза репетиции и вход по чекпойнту, выход из кафе посреди, «Назад» на каждом этапе
import assert from 'node:assert/strict'
import { finished, chatBack } from './e2e-checks.mjs'
import { sleep } from './e2e-driver.mjs'

const paused = v => !v.lesson && v.choice.includes('dialog-choice-lesson')

async function pauseRehearsal(api) {
  await api.drive({}, { stop: v => !!v.lesson && v.lesson.dots[0] > 0 })
  await api.page.getByTestId('lesson-back').click()
  await api.drive({}, { stop: paused })
}

export const breaks = [
  {
    name: 'пауза репетиции → выход → вход по чекпойнту', run: async api => {
      await pauseRehearsal(api)
      const cp = await api.checkpoint()
      assert.equal(cp?.resume?.step, 1, `чекпойнт паузы: ${JSON.stringify(cp)}`)
      await chatBack(api.page)
      await api.open()
      let first = null
      const v = await api.drive({}, { stop: view => { if (view.lesson?.dots.length) first ??= view.lesson.dots; return false } })
      assert.equal(first?.[0], 2, `репетиция не продолжилась с чекпойнта: точки ${JSON.stringify(first)}`)
      await finished(api, v)
    },
  },
  {
    name: 'выход из кафе посреди → вход: чат историей, кафе заново', run: async api => {
      await api.drive({ skipLesson: true }, { stop: v => v.turn === 'sugar' })
      await api.page.evaluate(() => { const all = JSON.parse(localStorage.getItem('pithy_final_cp_v1')); for (const k in all) all[k].started = true; localStorage.setItem('pithy_final_cp_v1', JSON.stringify(all)) }) // как после start_lesson у входа в урок
      await api.page.getByTestId('dialog-close').click()
      const cp = await api.checkpoint()
      assert.ok(cp?.stage === 'cafe' && cp.seen && cp.started, `чекпойнт после выхода из кафе: ${JSON.stringify(cp)}`)
      assert.deepEqual(api.awards(), {}, 'начисления до конца сцены')
      await api.open()
      const t = Date.now()
      let turns = null
      await api.drive({ skipLesson: true }, { stop: v => v.choice.length > 0 })
      assert.ok(Date.now() - t < 6000, 'чат при повторном входе не показан историей')
      const v = await api.drive({ skipLesson: true }, { stop: view => { if (view.turn) turns ??= view.turn; return false } })
      assert.equal(turns, 'hello', `кафе началось не сначала: ${turns}`)
      await finished(api, v)
    },
  },
  {
    name: '«Назад» на каждом этапе', run: async api => {
      await sleep(1500)
      await chatBack(api.page) // вступление чата
      assert.equal(await api.page.evaluate(() => window.__final.closed), 1, '«Назад» в чате не закрыл финал')
      await api.open()
      await pauseRehearsal(api) // репетиция: стрелка возвращает в чат
      await chatBack(api.page)
      await api.open()
      await api.drive({ skipLesson: true }, { stop: v => v.scene && !v.turn }) // кафе до звонка
      await api.page.getByTestId('dialog-close').click()
      await api.open()
      await api.drive({ skipLesson: true }, { stop: v => v.turn === 'order' }) // кафе посреди: Escape
      await api.page.keyboard.press('Escape')
      await api.open()
      await api.drive({ skipLesson: true }, { stop: v => v.done.length > 0 && !v.scene }) // разбор
      await sleep(1500)
      await chatBack(api.page) // итог готов — стрелка открывает его
      const v = await api.drive({ skipLesson: true })
      await finished(api, v)
    },
  },
]
