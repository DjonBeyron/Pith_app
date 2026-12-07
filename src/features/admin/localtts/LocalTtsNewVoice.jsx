import { useState } from 'react'
import { createLocalVoice, designLocalVoice } from '../../../shared/lib/localTts/localTtsControl.js'
import ProgressLine from '../../../shared/ui/ProgressLine.jsx'

// Готовый голос Мии (владелец 2026-12-07: «стандартный женский нежный стервозный пресет без обучения»): то же «придумать по описанию», но описание зашито и вариант один
const MIA_STANDARD = { title: 'Мия', count: 1, instruct: 'Young woman in her mid-twenties. Soft, gentle, slightly breathy voice with a sassy, teasing, a little bitchy attitude: confident, playful, a hint of sarcasm. Medium-high pitch, clear articulation, unhurried pace.' }

// Вкладка «Озвучка ПК» → «Новый голос». Два пути: (1) из своей записи — файл, название, какой кусок взять; текст куска можно не писать (сервер распознает сам);
// (2) придумать по описанию (для Мии) — несколько вариантов-пресетов, ход «вариант N из M» приходит с сервера.
export default function LocalTtsNewVoice({ job, refresh }) {
  const [file, setFile] = useState(null)
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [start, setStart] = useState(0)
  const [seconds, setSeconds] = useState(18)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [dTitle, setDTitle] = useState('Мия')
  const [instruct, setInstruct] = useState('Young woman, warm friendly barista, light and smiling voice, clear calm speech, medium-high pitch')
  const make = async () => {
    setBusy(true); setMsg('')
    try { const v = await createLocalVoice(file, { title: title.trim(), text, start, seconds }); setMsg(`Голос «${v.title}» создан. Текст образца: «${v.text || 'не распознан — будет только тембр'}»`); setFile(null); refresh() } catch (e) { setMsg(`Не получилось: ${e.message}`) }
    setBusy(false)
  }
  const design = async (opts = { title: dTitle.trim() || 'Голос', instruct }) => { setMsg(''); try { await designLocalVoice(opts); refresh() } catch (e) { setMsg(`Не получилось: ${e.message}`) } }
  const running = job?.state === 'run'
  return (
    <section className="aspBlock" data-testid="ltt-new">
      <h3 className="aspH">Новый голос из своей записи</h3>
      <p className="aspHint">Модель перенимает голос по образцу 10–25 секунд — это занимает секунды, долгой тренировки не нужно.</p>
      <ul className="aspHint lttTips">
        <li>Кусок без музыки, шума, смеха и эха; одна ровная фраза «как обычно говорит Пит», без долгих пауз.</li>
        <li>Начало и конец — на тишине, а не посреди слова: подберите «с секунды» и «длину».</li>
        <li>Текст куска — слово в слово (после создания его можно поправить у пресета).</li>
        <li>Сделайте 3–4 пресета из разных кусков и сравните в «Пробе» — похожесть сильно зависит от куска.</li>
      </ul>
      <label className="aspLabel">Файл записи (wav, mp3, flac, ogg)<input type="file" accept="audio/*,.wav,.mp3,.flac,.ogg" onChange={e => { const f = e.target.files?.[0] ?? null; setFile(f); if (f && !title) setTitle(f.name.replace(/\.[^.]+$/, '')) }} data-testid="ltt-file" /></label>
      <label className="aspLabel">Название пресета<input className="aspInput" value={title} onChange={e => setTitle(e.target.value)} placeholder="Пит — спокойный" /></label>
      <div className="aspRow">
        <label className="aspLabel">Взять с секунды<input className="aspInput lttNum" type="number" min="0" value={start} onChange={e => setStart(Math.max(0, +e.target.value || 0))} /></label>
        <label className="aspLabel">Длина, с<input className="aspInput lttNum" type="number" min="5" max="30" value={seconds} onChange={e => setSeconds(Math.min(30, Math.max(5, +e.target.value || 18)))} /></label>
      </div>
      <label className="aspLabel">Что сказано в этом куске (можно не заполнять — распознается само)<textarea className="aspInput" rows={2} value={text} onChange={e => setText(e.target.value)} /></label>
      <div className="aspRow"><button type="button" className="aspSay" disabled={busy || !file || !title.trim()} onClick={make} data-testid="ltt-make">{busy ? 'Создаю голос…' : 'Создать голос'}</button></div>
      <h3 className="aspH">Готовый голос Мии</h3>
      <p className="aspHint">Нежный женский голос с характером — без записи и настройки. Один вариант; если пока нет другого придуманного голоса, он сам станет голосом Мии. Не понравился — нажмите ещё раз (выйдет другой) или опишите свой ниже.</p>
      <div className="aspRow"><button type="button" className="aspSay" disabled={running} onClick={() => design(MIA_STANDARD)} data-testid="ltt-mia-standard">{running ? 'Создаю…' : 'Создать голос Мии'}</button></div>
      <h3 className="aspH">Придумать голос по описанию</h3>
      <label className="aspLabel">Название<input className="aspInput" value={dTitle} onChange={e => setDTitle(e.target.value)} /></label>
      <label className="aspLabel">Описание голоса (по-английски)<textarea className="aspInput" rows={2} value={instruct} onChange={e => setInstruct(e.target.value)} /></label>
      <div className="aspRow"><button type="button" className="aspSay" disabled={running || !instruct.trim()} onClick={() => design()}>{running ? 'Придумываю…' : 'Придумать 3 варианта'}</button></div>
      {running && <ProgressLine done={job.done ?? 0} total={job.total ?? 3} text={job.text} unit="вариантов" />}
      {job?.state === 'fail' && <p className="aspHint aspBad" role="alert">Не получилось придумать: {job.error}</p>}
      {msg && <p className="aspHint" role="status">{msg}</p>}
    </section>
  )
}
