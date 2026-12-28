import { Line, Lines } from './LessonFields.jsx'
import { listOf, listText } from '../../../dialog/canvas/finalMetaEdit.js'

// Общие настройки репетиции (свёрнутая карточка): реплики Пита, которые не привязаны к шагу, и слова модуля. Поля — как их читает плеер (dialog/lesson/lessonScript.js → lessonOf).
export default function LessonSettingsCard({ lesson, set }) {
  return (
    <details className="fleCard fleSettings" data-testid="lesson-settings">
      <summary>Общие настройки репетиции: слова модуля, напоминания и зачины Пита</summary>
      <Line label="Слова модуля (через запятую) — первыми выделяются цветом" en value={listText(lesson.moduleWords)} placeholder="I'm, trying, to, please, both" onChange={v => set({ moduleWords: listOf(v) })} />
      <Lines label="Зачины Пита после касания пилюли (tries, по кругу)" value={lesson.tries} placeholder={'попробуй сказать\nскажи вслух'} onChange={v => set({ tries: v })} />
      <Line label="Если заговорили, не нажав пилюлю (noTap)" value={lesson.noTap} placeholder="сначала нажми на пилюлю, потом произнеси её" onChange={v => set({ noTap: v })} />
      <Lines label="Напоминание после долгого молчания (idle): 1-я строка — пилюля не выбрана, 2-я — выбрана" value={lesson.idle} placeholder={'нажми на любую фразу и скажи её вслух\nскажи эту фразу вслух'} onChange={v => set({ idle: v })} />
      <Lines label="Скрытие перевода (hideTr), три реплики: показ кнопки / кнопка в кружок / «верни вот сюда»" rows={3} value={lesson.hideTr} placeholder={'у тебя отлично получается, давай я скрою перевод\nи не буду его проговаривать\nты можешь вернуть его вот на эту кнопку'} onChange={v => set({ hideTr: v })} />
    </details>
  )
}
