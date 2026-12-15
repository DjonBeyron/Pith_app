import { useState } from 'react'
import { designMossVoice, setMossRole } from '../../../../shared/lib/localTts/mossControl.js'
import { deleteLocalVoice, voiceSampleUrl } from '../../../../shared/lib/localTts/localTtsControl.js'
import { localTtsCfg, setLocalTtsCfg } from '../../../../shared/lib/localTtsApi.js'
import ProgressLine from '../../../../shared/ui/ProgressLine.jsx'

const IDEAS = [
  ['Пафосная, мягкая', 'Young woman. Soft, velvety, warm voice with a grand, theatrical, slightly pompous manner: confident, elegant, unhurried, smooth and gentle, no harshness.'],
  ['Тёплая бариста', 'Young woman, warm friendly barista, light smiling voice, clear calm speech, medium-high pitch.'],
  ['Дерзкая, нежная', 'Young woman in her mid-twenties. Soft, gentle, slightly breathy voice with a sassy, teasing attitude: confident, playful, a hint of sarcasm.'],
]
const RANGES = [
  ['temperature', 'Живость', 0.8, 2.4, 0.05, 'выше — варианты сильнее отличаются друг от друга и эмоциональнее, но чаще брак'],
  ['top_p', 'Разброс', 0.3, 1, 0.05, 'ниже — голоса ровнее и похожи между собой'],
  ['count', 'Сколько вариантов', 1, 8, 1, 'каждый — отдельный пресет; один вариант считается 5–15 секунд'],
]
const PITCH = [['high', 'Высокий (женский)'], ['low', 'Низкий (мужской)'], ['any', 'Любой']]

// MOSS → «Придумать голос»: голос без записи и без дообучения (владелец 2026-12-14: «пафосный, но мягкий» голос Мии). Модель говорит пробную фразу без образца — каждый раз новым голосом;
// владелец меняет описание, фразу, живость, разброс, число вариантов и высоту, слушает варианты и одной кнопкой делает понравившийся голосом Мии. Ход «вариант N из M» приходит с сервера (job).
// roles — кто какой голос, как записано на ПК: голос Мии хранится там (с копией образца), новые варианты его не трогают, удалить его нельзя.
export default function MossDesign({ job, voices, roles, refresh, tuned }) {
  const [f, setF] = useState({ title: 'Мия', instruct: IDEAS[0][1], sample: 'Hi! Welcome to Mikafe. A pizza for you? We have cheese and pepperoni. Small or large? Anything else, or is that all for today?', count: 4, temperature: 1.7, top_p: 0.8, pitch: 'high' })
  const [mine, setMia] = useState(() => localTtsCfg('moss').mia)
  const mia = roles?.mia ?? mine
  const now = voices.find(v => v.code === mia)
  const pick = async v => { setMsg(''); setMia(setLocalTtsCfg({ mia: v.code }, 'moss').mia); try { await setMossRole('mia', v.code); refresh() } catch (e) { setMsg(`Не получилось записать выбор на компьютер: ${e.message}`) } }
  const [msg, setMsg] = useState('')
  const set = patch => setF(v => ({ ...v, ...patch }))
  const running = job?.state === 'run'
  const go = async () => { setMsg(''); try { await designMossVoice(f); refresh() } catch (e) { setMsg(`Не получилось: ${e.message}`) } }
  const made = (job?.codes ?? []).map(c => voices.find(v => v.code === c)).filter(Boolean)
  const drop = async v => { try { await deleteLocalVoice(v.code, 'moss'); refresh() } catch (e) { setMsg(`Не получилось: ${e.message}`) } }
  return (
    <section className="aspBlock" data-testid="moss-design">
      <h3 className="aspH">Придумать голос без записи</h3>
      <p className="aspHint">Модель говорит пробную фразу без образца — каждый раз новым голосом. Понравившийся вариант становится пресетом: дальше модель говорит им в уроках, как любым другим голосом. Дообучение не нужно.</p>
      {tuned && <p className="aspHint aspBad" role="alert">Сейчас включена дообученная модель: без образца она тянется к голосу, на котором училась. Для новых голосов включите базовую («Установка и сервер» → «Какая модель говорит»), а потом верните дообученную.</p>}
      <label className="aspLabel">Название<input className="aspInput" value={f.title} onChange={e => set({ title: e.target.value })} /></label>
      <div className="aspRow"><span className="aspHint">Готовые описания:</span>{IDEAS.map(([name, text]) => <button key={name} type="button" className={f.instruct === text ? 'aspChip aspChipOn' : 'aspChip'} onClick={() => set({ instruct: text })}>{name}</button>)}</div>
      <label className="aspLabel">Описание голоса (по-английски; это подсказка — модель может учесть её не полностью)<textarea className="aspInput" rows={3} value={f.instruct} onChange={e => set({ instruct: e.target.value })} data-testid="moss-design-instruct" /></label>
      <label className="aspLabel">Пробная фраза — её звук станет образцом голоса: какой в ней тон, таким голос и будет говорить<textarea className="aspInput" rows={2} value={f.sample} onChange={e => set({ sample: e.target.value })} /></label>
      <div className="aspRow"><span className="aspHint">Высота голоса:</span>{PITCH.map(([id, name]) => <button key={id} type="button" className={f.pitch === id ? 'aspChip aspChipOn' : 'aspChip'} onClick={() => set({ pitch: id })}>{name}</button>)}</div>
      <p className="aspHint">Не подошедший по высоте вариант модель переделывает сама, до 4 попыток.</p>
      <div className="lttStyle">{RANGES.map(([key, name, min, max, step, hint]) => (
        <label key={key} className="lttRange"><span><b>{name}: {f[key]}</b><i>{hint}</i></span>
          <input type="range" min={min} max={max} step={step} value={f[key]} onChange={e => set({ [key]: +e.target.value })} data-testid={`moss-design-${key}`} /></label>
      ))}</div>
      <div className="aspRow"><button type="button" className="aspSay" disabled={running || !f.sample.trim()} onClick={go} data-testid="moss-design-go">{running ? 'Придумываю…' : `Придумать ${f.count} ${f.count === 1 ? 'вариант' : f.count < 5 ? 'варианта' : 'вариантов'}`}</button></div>
      {running && <ProgressLine done={job.done ?? 0} total={job.total ?? f.count} text={job.text} unit="вариантов" />}
      {job?.state === 'fail' && <p className="aspHint aspBad" role="alert">Не получилось придумать: {job.error}</p>}
      {msg && <p className="aspHint aspBad" role="alert">{msg}</p>}
      <p className="aspHint" role="status" data-testid="moss-design-mia">{now ? `Сейчас голос Мии — «${now.title}». Он записан на компьютере, новые варианты его не меняют, удалить его нельзя, пока не назначите Мии другой.` : 'Голос Мии пока не выбран.'}</p>
      {made.length > 0 && <h3 className="aspH">Варианты последнего запуска</h3>}
      {made.map(v => (
        <div key={v.code} className="lttVoice" data-testid={`moss-design-${v.code}`}>
          <div className="lttVoiceHead"><b>{v.title}</b><span className="aspHint">{v.source}, {v.seconds} с</span></div>
          <audio controls preload="none" src={voiceSampleUrl(v.code, 'moss')} />
          <div className="aspRow">
            <button type="button" className={mia === v.code ? 'aspChip aspChipOn' : 'aspChip'} onClick={() => pick(v)}>{mia === v.code ? 'Это голос Мии' : 'Сделать голосом Мии'}</button>
            <button type="button" className="aspChip" disabled={mia === v.code} onClick={() => drop(v)}>Удалить</button>
          </div>
        </div>
      ))}
      {made.length > 0 && <p className="aspHint">Все варианты лежат и в «Голосах» — лишние удалите. Как голос звучит на другой фразе, проверьте в «Пробе».</p>}
    </section>
  )
}
