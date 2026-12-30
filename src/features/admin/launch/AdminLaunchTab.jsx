import { useState, useEffect, useMemo, useCallback } from 'react'
import { loadLaunchData } from './launchLoad.js'
import { buildLaunchStats } from './launchStats.js'
import { launchVerdict } from './launchVerdict.js'
import LaunchContent from './LaunchContent.jsx'
import HelpButton from './help/HelpButton.jsx'
import AdminLadderCard from '../ladder/AdminLadderCard.jsx'
import '../../../styles/admin-launch.css'

// Админ → «Запуск»: готово ли приложение для нового человека. Сверху — один итог про всё (launchVerdict.js), ниже два раздела:
//  A. «Первая игра новичка» — слова игры-знакомства (ladder/AdminLadderCard.jsx): это настраивается прямо здесь;
//  B. «Наполнение приложения» — минимумы контента (LaunchContent.jsx; пороги — launchThresholds.js, подсчёт — launchStats.js).
// Разделы связаны одним счётом: «Первая игра новичка» — одно из условий (launchIntro.js), поэтому сохранение слов игры сразу
// меняет общий счёт, без перезагрузки. Отчёт scripts/launch-stats.mjs считает то же наполнение без этого условия.
export default function AdminLaunchTab() {
  const [res, setRes] = useState(null) // null — загрузка; { data } | { error }
  const [intro, setIntro] = useState(null) // собирается ли первая игра (сообщает раздел A); null — ещё неизвестно
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let cancelled = false
    loadLaunchData()
      .then(data => ({ data }))
      .catch(e => ({ error: e?.message || String(e) }))
      .then(r => { if (!cancelled) setRes(r) })
    return () => { cancelled = true }
  }, [tick])

  const reload = useCallback(() => { setRes(null); setTick(t => t + 1) }, [])
  const stats = useMemo(() => (res?.data ? buildLaunchStats({ ...res.data, intro }) : null), [res, intro])
  const v = stats ? launchVerdict(stats) : null

  return (
    <div className="aeWrap lnWrap">
      <div className={`lnVerdict lnVerdict_${v?.tone ?? 'wait'}`} data-testid="launch-verdict" data-tone={v?.tone ?? 'wait'}>
        <div className="lnSecHead">
          <span className="lnVerdictText">{v ? v.text : 'Проверяю готовность…'}</span>
          <HelpButton id="total" />
        </div>
        {v && <div className="lnParts">{v.parts.map(p => <span key={p.id} className={`lnPart lnPart_${p.tone}`} data-testid={`launch-part-${p.id}`}>{p.text}</span>)}</div>}
        <HelpButton id="colors" caption="Что значат цвета" />
      </div>
      <AdminLadderCard onNow={setIntro} />
      <LaunchContent stats={stats} loading={res === null} error={res?.error} onReload={reload} />
    </div>
  )
}
