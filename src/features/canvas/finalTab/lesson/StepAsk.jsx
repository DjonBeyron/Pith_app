import { Line, Flag, Rate } from './LessonFields.jsx'

// Реплика собеседника в шаге репетиции — пузырём слева, как в «Разборе». kind 'ask' — фраза кафе сверху (выбирается из вопросов Мии в сцене: так правило «репетиция идёт по сцене»
// соблюдается само; своя фраза — вручную, линтер подсветит, если её нет в сцене), 'reply' — ответ бариста после слов ученика (подсказки — реакции Мии из сцены).
export default function StepAsk({ kind, line, options, listId, onChange }) {
  const l = line ?? {}
  const at = options.findIndex(o => o.text === l.text)
  const setText = text => { const hit = options.find(o => o.text === text); onChange({ text, ...(hit && !l.ru ? { ru: hit.ru } : {}) }) } // знакомая фраза сцены приносит свой перевод
  return (
    <div className={`drvMsg drvMsg--mia fleMsg${kind === 'reply' ? ' drvMsg--re' : ''}`}>
      <em>{kind === 'ask' ? 'Собеседник говорит (фраза сверху)' : 'Собеседник отвечает ученику'}</em>
      {kind === 'ask' && (
        <label className="fleField">
          <span>Реплика Мии из сцены</span>
          <select value={at < 0 ? '' : at} onChange={e => { const o = options[e.target.value]; onChange(o ? { text: o.text, ru: o.ru } : {}) }}>
            <option value="">{l.text ? '— своя фраза, не из сцены —' : '— выберите вопрос сцены —'}</option>
            {options.map((o, i) => <option key={i} value={i}>{o.label || o.turn}: {o.text}</option>)}
          </select>
        </label>
      )}
      <Line label="Английский" en value={l.text} list={kind === 'reply' ? listId : undefined} placeholder={kind === 'ask' ? 'What can I get you?' : 'Sure! (пусто — ответа нет)'} onChange={setText} />
      <Line label="Перевод" value={l.ru} onChange={ru => onChange({ ru })} />
      {kind === 'reply' && <Line label="Смысл голосом Пита" value={l.mean} placeholder="это значит, конечно" onChange={mean => onChange({ mean })} />}
      {(kind === 'reply' ? !!l.text : true) && (
        <div className="fleFlags">
          {kind === 'ask' && <Flag label="Без голоса" hint="фразу называет сам Пит в подводке: она встаёт на экран сразу с переводом, ДО его слов; со сценой не сверяется" checked={l.silent} onChange={silent => onChange({ silent })} />}
          {kind === 'ask' && <Flag label="Невнятно" hint="звучит быстро, сверху не печатается (урок «переспроси»)" checked={l.hidden} onChange={hidden => onChange({ hidden })} />}
          <Rate value={l.rate} onChange={rate => onChange({ rate })} />
        </div>
      )}
    </div>
  )
}
