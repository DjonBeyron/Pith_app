// Реплики каталога «Встряхнём память», которые в сегодняшней игре НЕ ЗВУЧАТ, — с причиной простыми словами. Сценарий (scenarioBuild.js) считает «не звучащей» любую реплику каталога, которой нет ни в одном его блоке;
// причина берётся отсюда. Сторож scenarioBuild.test.js: у каждой не звучащей реплики причина есть, и ни одна реплика из этого списка в сценарий не попала (попала — значит, игра изменилась: убрать её отсюда).
const CLIMB = 'этапы «Вершина» и «Спуск» в игру не входят (играется «Пинг-понг + фразы + финал»)'
const MEMORY_END = 'звучит только в игре из «Моей памяти», в итоге: Пит говорит про экзамен Мии (pitrace/raceDoneLine.js); в игре со стенда — обычная реплика итога'
const SPARE = 'запас: отдельное объявление круга заменила стартовая реплика'
export const UNUSED_WHY = {
  race_done_far_1: MEMORY_END, race_done_far_2: MEMORY_END, race_done_near_1: MEMORY_END, race_done_near_2: MEMORY_END, race_done_exam_1: MEMORY_END, race_done_exam_2: MEMORY_END,
  race_sprint: SPARE, race_sprint_tap: SPARE,
  race_climb: CLIMB, race_climb_slip: CLIMB, race_climb_top: CLIMB, race_climb_time: CLIMB, race_descent: CLIMB,
  race_trap_pre: CLIMB, race_trap_mid: CLIMB, race_trap_short: CLIMB,
  race_drill_asks: 'только «Репетиция заказа» перед финалом-диалогом: вводная перед ходами-вопросами (в обычной игре не звучит)',
  race_ask_voice: 'только стенд: вопрос «голосом или руками» перед стартом',
  boss_mia_ru_wait: 'звучит только на медленном телефоне, пока русская модель слуха ещё грузится (прикрытие за «Я меняю правила», boss/useSwitchWait.js)',
}
