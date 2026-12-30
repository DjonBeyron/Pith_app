import { useLadderForm } from './useLadderForm.js'
import { LADDER_MAX } from './ladderForm.js'
import { ladderSteps } from './ladderSteps.js'
import LadderSteps from './LadderSteps.jsx'
import LadderStart from './LadderStart.jsx'
import LadderRows from './LadderRows.jsx'
import LadderPicker from './LadderPicker.jsx'
import LadderOwnAdd from './LadderOwnAdd.jsx'
import { CEFR_CREDIT } from './cefr/loadCefr.js'
import '../../../styles/admin-ladder.css'

// Админ → «Запуск» → «Лесенка первой игры»: какие слова услышит новый человек в игре-знакомстве «Встряхни память».
// Сверху — по чему игра идёт сейчас. Своей лесенки нет — выбор, с чего начать (LadderStart.jsx). Есть — «три шага»
// (LadderSteps.jsx: слова → озвучка → сохранить), список слов (LadderRows.jsx) и добавление слов под ним.
// Логика — ladderForm.js, состояние и сохранение — useLadderForm.js. deps — подмена загрузчиков в тестах.
const WHY = { offline: 'Не получилось загрузить слова или озвучку — проверь сеть и нажми «Обновить».', few: 'Годных слов меньше шести: игра-знакомство сейчас не собирается и новичкам не предлагается.' }

function nowText(now, editing) {
  if (!now.ok && now.why !== 'offline' && now.hasSetting) return { tone: 'Bad', text: 'В своей лесенке годных слов меньше шести — игра-знакомство не собирается. Пройди шаги ниже.' }
  if (!now.ok && editing && now.why !== 'offline') return { tone: 'Bad', text: 'Игра-знакомство пока не собирается — пройди три шага ниже.' }
  if (!now.ok) return { tone: 'Bad', text: WHY[now.why] ?? WHY.few }
  if (now.source === 'setting') return { tone: 'Ok', text: `Сейчас игра идёт по своей лесенке: ${now.words.length} слов.` }
  return now.hasSetting
    ? { tone: 'Warn', text: 'Своя лесенка сохранена, но годных слов в ней меньше шести — игра подбирает слова сама. Пройди шаги ниже.' }
    : { tone: 'Info', text: 'Слова подобраны автоматически, своя лесенка не задана.' }
}

export default function AdminLadderCard({ deps }) {
  const f = useLadderForm(deps)
  const head = (
    <div className="aeHead">
      <span className="aeTitle">Лесенка первой игры</span>
      <button className="aeRefresh" onClick={f.reload} disabled={f.loading || f.busy}>Обновить</button>
    </div>
  )
  if (f.loading) return <section className="ldCard" data-testid="ladder-card">{head}<p className="aeHint">Загружаю слова…</p></section>
  if (f.error) return <section className="ldCard" data-testid="ladder-card">{head}<p className="aeError">Не удалось загрузить: {f.error}</p></section>
  const st = nowText(f.now, f.editing)
  const voiceBusy = f.voice.busy != null
  return (
    <section className="ldCard" data-testid="ladder-card">
      {head}
      <p className="aeHint">Слова, с которых новичок начинает игру «Встряхни память»: 6–8 слов от простых к трудным, одни для всех.</p>
      <div className={`ldNow ldNow${st.tone}`} data-testid="ladder-now">{st.text}</div>

      {!f.editing && (
        <>
          <LadderStart canAuto={f.now.ok} onPreset={f.takePreset} onAuto={f.takeAuto} onEmpty={f.startEmpty} />
          {f.now.words.length > 0 && <><p className="ldStepNote">Сейчас игра берёт эти слова:</p><LadderRows view={f.now.words.map(w => ({ ...w, why: null }))} /></>}
        </>
      )}

      {f.editing && (
        <>
          {f.restored && <p className="ldStepNote" data-testid="ladder-restored">Это несохранённые правки с прошлого раза. «Обновить» вернёт сохранённое.</p>}
          <LadderSteps steps={ladderSteps(f)} dirty={f.dirty} saving={f.busy} voiceBusy={voiceBusy} onVoice={() => f.voice.voice(f.rows)} onSave={f.saveRows} />
          {f.msg && <p className={f.msg.kind === 'ok' ? 'ldOk' : 'aeError'} role="status" data-testid="ladder-msg">{f.msg.text}</p>}
          <LadderRows view={f.view} edit={f.edit} voice={f.voice} disabled={f.busy || voiceBusy} />
          {f.rows.length >= LADDER_MAX
            ? <p className="ldStepNote" data-testid="ladder-full">В лесенке уже {LADDER_MAX} слов — чтобы добавить другое, убери одно («Изменить» → ✕).</p>
            : (
              <div className="ldMore">
                <LadderPicker pool={f.pool} rows={f.rows} edit={f.edit} disabled={f.busy} />
                <LadderOwnAdd rows={f.rows} edit={f.edit} cefr={f.cefr} disabled={f.busy} />
              </div>
            )}
          <div className="ldOther">
            <span className="ldStepNote">Начать заново:</span>
            <button className="ldLink" onClick={f.takePreset} disabled={f.busy} data-testid="ladder-use-preset">готовый набор</button>
            <button className="ldLink" onClick={f.takeAuto} disabled={f.busy || !f.now.ok} data-testid="ladder-use-auto">автоподбор из фраз</button>
            {f.hasSaved && <button className="ldLink" onClick={f.resetToAuto} disabled={f.busy} data-testid="ladder-reset">убрать свою лесенку</button>}
          </div>
        </>
      )}
      {!f.editing && f.msg && <p className={f.msg.kind === 'ok' ? 'ldOk' : 'aeError'} role="status" data-testid="ladder-msg">{f.msg.text}</p>}
      <p className="ldCredit">{CEFR_CREDIT}</p>
    </section>
  )
}
