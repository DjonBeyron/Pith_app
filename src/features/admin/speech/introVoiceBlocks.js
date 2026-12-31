import { FEED_LINES_OF } from '../../pitrace/intro/introLines.js'

// Раскладка реплик «Знакомства» во вкладке «Голос»: два блока (лента и игра), внутри — части по моменту, реплики в порядке речи Пита.
// Чистая функция: rows — строки таблицы озвучки с id реплики (группа intro из useRaceVoiceTable).
const FEED_PARTS = [
  { title: 'Первое приглашение (слайд Пита после трёх роликов)', ids: FEED_LINES_OF.invite },
  { title: 'Повторное приглашение (на следующий день)', ids: FEED_LINES_OF.again },
  { title: 'После «Не сейчас»: вернуться можно', ids: FEED_LINES_OF.later },
]
const GAME_PARTS = [
  { title: 'Начало игры — отвечает голосом', ids: ['intro_start'] },
  { title: 'Начало игры — отвечает пальцами', ids: ['intro_start_tap'] },
  { title: 'Конец игры', ids: ['intro_done'] },
]

export function introVoiceBlocks(rows) {
  const by = new Map(rows.map(r => [r.id, r])), used = new Set()
  const parts = list => list.map(p => ({ title: p.title, rows: p.ids.map(id => by.get(id)).filter(Boolean) })).filter(p => p.rows.length)
  const block = (id, title, hint, list) => { const ps = parts(list); ps.forEach(p => p.rows.forEach(r => used.add(r.id))); return { id, title, hint, parts: ps, rows: ps.flatMap(p => p.rows) } }
  const feed = block('intro-feed', 'Приглашение Пита в ленте', 'Что Пит говорит на своём слайде в ленте, зовя в первую игру.', FEED_PARTS)
  const game = block('intro-game', 'Первая игра новичка — реплики Пита', 'Что Пит говорит внутри первой игры «Встряхни память».', GAME_PARTS)
  const rest = rows.filter(r => !used.has(r.id)) // новая реплика каталога, которой ещё нет в раскладке, не теряется
  if (rest.length) { game.parts.push({ title: 'Прочее', rows: rest }); game.rows.push(...rest) }
  return [feed, game].filter(b => b.rows.length)
}
