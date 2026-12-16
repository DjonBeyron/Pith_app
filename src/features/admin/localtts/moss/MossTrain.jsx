import { useState } from 'react'
import { mossCmd, slug, setVerdict } from '../../../../shared/lib/localTts/mossControl.js'
import ProgressLine from '../../../../shared/ui/ProgressLine.jsx'
import MossTrainHelp from './MossTrainHelp.jsx'

const DEPTH = [
  ['light', 'Лёгкое', 'учится верхняя четверть сети — быстрее всего и меньше всего памяти'],
  ['medium', 'Среднее', 'учится верхняя половина сети — рекомендуем для видеокарты на 24–32 ГБ'],
  ['full', 'Полное', 'учится вся сеть, как в инструкции MOSS-TTS; нужно от 44 ГБ видеопамяти. На карте меньше (в том числе на 32 ГБ) обучение само пойдёт как «Среднее»: иначе оно идёт в десятки раз медленнее'],
]

// «Дообучение» → шаг 3 «Обучение»: набор, имя модели, число эпох, глубина. «Начать» — пускатель выключает серверы озвучки (видеокарта нужна целиком) и запускает обучение;
// ход честный: этап, шаг из стольких-то, ошибка модели (loss), сколько осталось — их пишет сам процесс обучения. Ниже — готовые модели: включить (сервер перезапустится с ней) или удалить.
export default function MossTrain({ m, sets, voices, refresh }) {
  const [set, setSet] = useState('')
  const [name, setName] = useState('')
  const [epochs, setEpochs] = useState(3)
  const [depth, setDepth] = useState('medium')
  const [ref, setRef] = useState('')
  const [msg, setMsg] = useState('')
  const pick = set || sets[0]?.name || ''
  const verdict = setVerdict(sets.find(s => s.name === pick))
  const t = m.train
  const run = m.training
  const cmd = async (c, body, text) => { setMsg(`${text}…`); try { await mossCmd(c, body); setMsg(''); refresh() } catch (e) { setMsg(`Не получилось: ${e.message}`) } }
  const start = () => { if (window.confirm('Начать дообучение? Серверы озвучки (Квин и MOSS) на это время выключатся — видеокарта нужна целиком. Обучение идёт от десятков минут до нескольких часов.')) cmd('train', { dataset: pick, name: slug(name) || `${pick}-${epochs}e`, epochs, depth, ref }, 'Запускаю обучение') }
  const drop = x => { if (window.confirm(`Удалить модель «${x.run} · ${x.ckpt}» (${x.gb} ГБ)?`)) cmd('model-delete', { path: x.path }, 'Удаляю') }
  return (
    <section className="aspBlock" data-testid="moss-train">
      <h3 className="aspH">3. Обучение</h3>
      <MossTrainHelp />
      {!run && <>
        <div className="aspRow">
          <label className="aspLabel">Набор фраз<select className="aspInput" value={pick} onChange={e => setSet(e.target.value)} data-testid="moss-train-set">{sets.length === 0 && <option value="">нет наборов</option>}{sets.map(s => <option key={s.name} value={s.name}>{s.name}</option>)}</select></label>
          <label className="aspLabel">Имя модели (латиницей)<input className="aspInput" value={name} onChange={e => setName(e.target.value)} placeholder={pick ? `${pick}-${epochs}e` : 'pit-3e'} /></label>
          <label className="aspLabel">Эпох<input className="aspInput lttNum" type="number" min="1" max="20" value={epochs} onChange={e => setEpochs(Math.min(20, Math.max(1, +e.target.value || 1)))} /></label>
        </div>
        {pick && <p className={verdict.ok ? 'aspHint' : 'aspHint aspBad'}>Набор «{pick}»: {verdict.text}.</p>}
        <div className="aspRow"><span className="aspHint">Глубина:</span>{DEPTH.map(([id, title]) => <button key={id} type="button" className={depth === id ? 'aspChip aspChipOn' : 'aspChip'} onClick={() => setDepth(id)}>{title}</button>)}</div>
        <p className="aspHint">{DEPTH.find(d => d[0] === depth)[2]}.</p>
        <label className="aspLabel">Образец голоса для обучения
          <select className="aspInput" value={ref} onChange={e => setRef(e.target.value)}><option value="">взять сам из набора (самая длинная фраза; сохранится пресетом)</option>{voices.map(v => <option key={v.code} value={v.code}>пресет «{v.title}»</option>)}</select></label>
        <p className="aspHint">После каждой эпохи сохраняется отдельная модель, около 9 ГБ: на {epochs} эпох нужно примерно {epochs * 9} ГБ{m.free_gb != null ? ` (свободно ${m.free_gb} ГБ)` : ''}. Лишние удалите после прослушивания.</p>
        <div className="aspRow"><button type="button" className="aspSay" disabled={!pick || !verdict.ok || !m.installed} onClick={start} data-testid="moss-train-go">Начать дообучение</button></div>
      </>}
      {t && (
        <div className={t.state === 'fail' ? 'lttOff' : 'mossRun'} role="status" data-testid="moss-train-run">
          <p><b>Модель «{t.name}»</b>: {t.state === 'done' ? 'обучение закончено' : t.state === 'fail' ? 'обучение остановилось' : `${t.stage || 'идёт'}…`}{t.clips ? ` · фраз ${t.clips}` : ''}{t.epoch ? ` · эпоха ${t.epoch} из ${t.epochs}` : ''}{t.loss != null ? ` · ошибка модели ${t.loss} (чем меньше, тем лучше)` : ''}{run && t.eta ? ` · осталось ≈ ${t.eta}` : ''}</p>
          {run && t.total > 0 && <ProgressLine done={t.step} total={t.total} text={t.stage} stepSec={t.sec} unit={t.unit || 'шагов обучения'} eta={false} />}
          {run && !(t.total > 0) && <p className="aspHint" data-testid="moss-train-wait">Сейчас: «{t.stage || 'запускаю'}»{t.sec != null ? ` — идёт ${Math.floor(t.sec / 60)}:${String(t.sec % 60).padStart(2, '0')}` : ''}. Полосы у этого этапа нет: считать в нём нечего, он длится от десятков секунд до пары минут.</p>}
          {t.note && <p className="aspHint" data-testid="moss-train-note">{t.note}.</p>}
          {run && t.vram && <p className={t.tight ? 'aspHint aspBad' : 'aspHint'} role={t.tight ? 'alert' : undefined} data-testid="moss-train-vram">Видеопамять: занято {t.vram[0]} из {t.vram[1]} ГБ{t.step_s ? ` · шаг обучения ${t.step_s} с` : ''}{t.tight ? ' — память переполнена, обучение идёт во много раз медленнее. Остановите и выберите глубину меньше.' : ''}</p>}
          {t.state === 'fail' && <pre className="lttLog">{t.error}</pre>}
          {t.state === 'done' && <p>Выберите модель ниже, нажмите «Включить» и послушайте в «Пробе» с набором «Для дообученной». Сравните эпохи между собой и с базовой моделью.</p>}
          {run && <button type="button" className="aspChip" onClick={() => window.confirm('Остановить обучение? Уже сохранённые эпохи останутся.') && cmd('train-stop', {}, 'Останавливаю')} data-testid="moss-train-stop">Остановить обучение</button>}
        </div>
      )}
      <h3 className="aspH">Готовые модели</h3>
      {(m.models ?? []).length === 0 && <p className="aspHint">Дообученных моделей пока нет.</p>}
      {(m.models ?? []).map(x => (
        <div key={x.path} className="mossRow">
          <b>{x.run}</b><span className="aspHint">{x.ckpt.replace('checkpoint-epoch-', 'эпоха ').replace('checkpoint-last', 'последняя')} · {x.gb} ГБ{m.model === x.path ? ' · сейчас включена' : ''}</span>
          <button type="button" className={m.model === x.path && m.server === 'on' ? 'aspChip aspChipOn' : 'aspChip'} disabled={run} onClick={() => cmd('start', { model: x.path }, 'Запускаю сервер с этой моделью')}>Включить</button>
          <button type="button" className="aspChip" disabled={run} onClick={() => drop(x)}>Удалить</button>
        </div>
      ))}
      {(m.models ?? []).length > 0 && <div className="aspRow"><button type="button" className={m.model === '' && m.server === 'on' ? 'aspChip aspChipOn' : 'aspChip'} disabled={run} onClick={() => cmd('start', { model: '' }, 'Запускаю базовую модель')}>Включить базовую модель</button></div>}
      {msg && <p className="aspHint" role="status" data-testid="moss-train-msg">{msg}</p>}
    </section>
  )
}
