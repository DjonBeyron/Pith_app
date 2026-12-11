import { useState } from 'react'
import { designLocalVoice } from '../../../shared/lib/localTts/localTtsControl.js'
import ProgressLine from '../../../shared/ui/ProgressLine.jsx'

// Готовый голос Мии (владелец 2026-12-07: «стандартный женский нежный стервозный пресет без обучения»): то же «придумать по описанию», но описание зашито и вариант один
const MIA_STANDARD = { title: 'Мия', count: 1, instruct: 'Young woman in her mid-twenties. Soft, gentle, slightly breathy voice with a sassy, teasing, a little bitchy attitude: confident, playful, a hint of sarcasm. Medium-high pitch, clear articulation, unhurried pace.' }

// «Озвучка ПК» → «Придумать голос»: без записи. Два блока: готовый голос Мии одной кнопкой и свой голос по описанию (три варианта-пресета, ход «вариант N из M» приходит с сервера).
export default function LocalTtsDesign({ job, refresh }) {
  const [msg, setMsg] = useState('')
  const [dTitle, setDTitle] = useState('Мия')
  const [instruct, setInstruct] = useState('Young woman, warm friendly barista, light and smiling voice, clear calm speech, medium-high pitch')
  const design = async (opts = { title: dTitle.trim() || 'Голос', instruct }) => { setMsg(''); try { await designLocalVoice(opts); refresh() } catch (e) { setMsg(`Не получилось: ${e.message}`) } }
  const running = job?.state === 'run'
  const status = <>
    {running && <ProgressLine done={job.done ?? 0} total={job.total ?? 3} text={job.text} unit="вариантов" />}
    {job?.state === 'fail' && <p className="aspHint aspBad" role="alert">Не получилось придумать: {job.error}</p>}
    {msg && <p className="aspHint" role="status">{msg}</p>}
  </>
  return (
    <>
      <section className="aspBlock" data-testid="ltt-mia">
        <h3 className="aspH">Готовый голос Мии</h3>
        <p className="aspHint">Нежный женский голос с характером — без записи и настройки. Один вариант; если пока нет другого придуманного голоса, он сам станет голосом Мии. Не понравился — нажмите ещё раз (выйдет другой) или опишите свой ниже.</p>
        <div className="aspRow"><button type="button" className="aspSay" disabled={running} onClick={() => design(MIA_STANDARD)} data-testid="ltt-mia-standard">{running ? 'Создаю…' : 'Создать голос Мии'}</button></div>
      </section>
      <section className="aspBlock" data-testid="ltt-design">
        <h3 className="aspH">Придумать голос по описанию</h3>
        <label className="aspLabel">Название<input className="aspInput" value={dTitle} onChange={e => setDTitle(e.target.value)} /></label>
        <label className="aspLabel">Описание голоса (по-английски)<textarea className="aspInput" rows={2} value={instruct} onChange={e => setInstruct(e.target.value)} /></label>
        <div className="aspRow"><button type="button" className="aspSay" disabled={running || !instruct.trim()} onClick={() => design()}>{running ? 'Придумываю…' : 'Придумать 3 варианта'}</button></div>
        {status}
      </section>
    </>
  )
}
