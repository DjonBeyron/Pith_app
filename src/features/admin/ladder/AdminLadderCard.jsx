import { useLadderForm } from './useLadderForm.js'
import { LADDER_MIN, LADDER_MAX } from './ladderForm.js'
import LadderRows from './LadderRows.jsx'
import LadderPicker from './LadderPicker.jsx'
import LadderOwnAdd from './LadderOwnAdd.jsx'
import { voiceJobs } from './ladderOwn.js'
import { CEFR_CREDIT } from './cefr/loadCefr.js'
import '../../../styles/admin-ladder.css'

// Админ → «Запуск» → «Лесенка первой игры»: какие слова услышит новый человек в игре-знакомстве «Встряхни память».
// Сверху — по чему игра идёт сейчас (своя лесенка или автоподбор), ниже — правка: слова, уровни, порядок. Логика — ladderForm.js,
// состояние и сохранение — useLadderForm.js. deps — подмена загрузчиков в тестах.
const WHY = { offline: 'Не получилось загрузить слова или озвучку — проверь сеть и нажми «Обновить».', few: 'Годных слов меньше шести: игра-знакомство сейчас не собирается и новичкам не предлагается.' }

function nowText(now) {
  if (!now.ok && now.why !== 'offline' && now.hasSetting) return { tone: 'Bad', text: 'В своей лесенке годных слов меньше шести, и подобрать слова из фраз игре не из чего: игра-знакомство сейчас не собирается и новичкам не предлагается. Исправь список ниже — причина написана у слова.' }
  if (!now.ok) return { tone: 'Bad', text: WHY[now.why] ?? WHY.few }
  if (now.source === 'setting') return { tone: 'Ok', text: `Сейчас игра идёт по своей лесенке: ${now.words.length} слов.` }
  return now.hasSetting
    ? { tone: 'Warn', text: 'Своя лесенка сохранена, но годных слов в ней меньше шести — игра подбирает слова сама. Исправь список ниже и сохрани.' }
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
  const st = nowText(f.now)
  const toVoice = f.editing ? voiceJobs(f.rows, f.voice.lib).length : 0 // сколько записей озвучки не хватает своим словам
  return (
    <section className="ldCard" data-testid="ladder-card">
      {head}
      <p className="aeHint">Слова, с которых новый человек начинает игру «Встряхни память». От {LADDER_MIN} до {LADDER_MAX} слов, одни и те же для всех. Порядок в списке — порядок в игре: от простых к трудным. Слова можно брать из фраз или вписать свои.</p>
      <div className={`ldNow ldNow${st.tone}`} data-testid="ladder-now">{st.text}</div>
      {f.now.dropped.length > 0 && <p className="ldWarn">Игра пропускает: {f.now.dropped.map(d => `${d.word} (${d.why})`).join('; ')}.</p>}

      {!f.editing && (
        <>
          {f.now.words.length > 0 && <LadderRows view={f.now.words.map(w => ({ ...w, why: null }))} />}
          <div className="ldBtns">
            <button className="primaryBtn" onClick={f.takeAuto} disabled={!f.now.ok} data-testid="ladder-use-auto">Взять автоподбор за основу</button>
            <button className="aeRefresh" onClick={f.takePreset} data-testid="ladder-use-preset">Взять готовый набор (8 слов)</button>
            <button className="aeRefresh" onClick={f.startEmpty}>Собрать с пустого списка</button>
          </div>
        </>
      )}

      {f.editing && (
        <>
          {f.restored && <p className="ldWarn" data-testid="ladder-restored">Это несохранённые правки с прошлого раза. Сохрани их или нажми «Обновить», чтобы вернуть сохранённое.</p>}
          <div className="ldCount" data-testid="ladder-count">Слов в лесенке: <b>{f.check.count}</b> (нужно {LADDER_MIN}–{LADDER_MAX}){f.dirty ? ' · есть несохранённые правки' : ''}</div>
          <LadderRows view={f.view} edit={f.edit} voice={f.voice} disabled={f.busy} />
          {toVoice > 0 && <button type="button" className="ldAdd" disabled={f.busy || f.voice.busy != null} onClick={() => f.voice.voice(f.rows)} data-testid="ladder-voice-all">{f.voice.busy != null ? `Озвучиваю: ${f.voice.busy}…` : `Озвучить всё, чего не хватает (${toVoice})`}</button>}
          <LadderPicker pool={f.pool} rows={f.rows} edit={f.edit} disabled={f.busy} />
          <LadderOwnAdd rows={f.rows} edit={f.edit} cefr={f.cefr} disabled={f.busy} />
          {f.check.warnings.map(w => <p key={w} className="ldWarn" data-testid="ladder-warning">{w}</p>)}
          {f.check.block && <p className="ldBlock" data-testid="ladder-block">Сохранить пока нельзя. {f.check.block}.</p>}
          <div className="ldBtns">
            <button className="primaryBtn" onClick={f.saveRows} disabled={f.busy || !!f.check.block || !f.dirty} data-testid="ladder-save">{f.busy ? 'Сохраняю…' : 'Сохранить'}</button>
            <button className="aeRefresh" onClick={f.takeAuto} disabled={f.busy} data-testid="ladder-use-auto">Взять автоподбор за основу</button>
            {f.hasSaved && <button className="aeRefresh" onClick={f.resetToAuto} disabled={f.busy} data-testid="ladder-reset">Вернуть автоподбор</button>}
          </div>
        </>
      )}
      <p className="ldCredit">{CEFR_CREDIT}</p>
      {f.msg && <p className={f.msg.kind === 'ok' ? 'ldOk' : 'aeError'} role="status" data-testid="ladder-msg">{f.msg.text}</p>}
    </section>
  )
}
