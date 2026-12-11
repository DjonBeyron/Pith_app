import { STYLE_LIMITS, STYLE_PRESETS, sameStyle } from '../../../shared/lib/localTts/voiceStyle.js'

const ROWS = [
  ['temperature', 'Живость интонации', 'ниже — ровнее и предсказуемее, выше — эмоциональнее, но чаще оговорки'],
  ['top_p', 'Разброс', 'ниже — осторожнее выбирает звучание; обычно 0.8–1'],
  ['bright', 'Яркость, дБ', 'поднимает верхние частоты: голос звонче, «сияет»; больше 6 — может шипеть'],
]

// «Проба» → «Как звучит»: готовые наборы и ползунки. value — { temperature, top_p, bright, loud } (voiceStyle.js). Настроение словами модель клонирования не понимает — оно берётся из образца.
export default function LocalTtsStyle({ value, onChange }) {
  return (
    <div className="lttStyle" data-testid="ltt-style">
      <div className="aspRow">{STYLE_PRESETS.map(p => <button key={p.id} type="button" className={sameStyle(p.style, value) ? 'aspChip aspChipOn' : 'aspChip'} onClick={() => onChange(p.style)}>{p.title}</button>)}</div>
      {ROWS.map(([key, name, hint]) => { const [min, max, step] = STYLE_LIMITS[key]; return (
        <label key={key} className="lttRange"><span><b>{name}: {value[key]}</b><i>{hint}</i></span>
          <input type="range" min={min} max={max} step={step} value={value[key]} onChange={e => onChange({ ...value, [key]: +e.target.value })} data-testid={`ltt-style-${key}`} /></label>
      ) })}
      <label className="lttCheck"><input type="checkbox" checked={value.loud} onChange={e => onChange({ ...value, loud: e.target.checked })} /> Выровнять громкость (тихая реплика станет в полную силу)</label>
    </div>
  )
}
