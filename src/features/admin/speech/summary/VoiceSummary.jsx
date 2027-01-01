import { useState } from 'react'
import HelpButton from '../../launch/help/HelpButton.jsx'
import useVoiceSummary from './useVoiceSummary.js'
import { summaryLine, voiceTotal } from './voiceSummary.js'
import '../../../../styles/admin-voice-summary.css'

// Админ → «Голос», САМЫЙ ПЕРВЫЙ блок: «Что не озвучено» (просьба владельца: «постоянно неясно, что где недостаёт… глобальная кнопка,
// показывающая, что где не достаёт по озвучке»). Свёрнут — одна строка: «Всё озвучено ✓» или «Не озвучено: N — показать».
// Раскрыт — список по разделам: где это слышит ученик, «озвучено X из Y» и одно действие: «Озвучить недостающие (N)» (если озвучка
// делается тем же кодом) либо «Открыть раздел». Красное — только там, где надо действовать.
// onOpenSub(sub) — открыть другую вкладку админки; блоки этой же вкладки раскрываются и прокручиваются на место.
const HELP_TEXT = [
  'Здесь собрано всё, что в приложении говорит голосом: реплики Пита и Мии, слова игр, фразы постов, финалы модулей.',
  'У каждого раздела — где это слышит ученик и сколько озвучено. Красное число — столько записей без голоса: ученик в этом месте увидит только текст.',
  '«Текст изменён» — голос есть, но говорит старые слова: его надо озвучить заново.',
  '«Озвучить недостающие» озвучивает сразу весь раздел. Если кредиты ElevenLabs кончились, приложение предложит занять их у второго аккаунта.',
]

function openBlock(testid, doc = document) {
  const bar = doc.querySelector(`[data-testid="${testid}-toggle"]`)
  if (!bar) return
  if (bar.getAttribute('aria-expanded') !== 'true') bar.click()
  bar.scrollIntoView({ block: 'start', behavior: 'smooth' })
}

export default function VoiceSummary({ onOpenSub = null, deps }) {
  const s = useVoiceSummary(null, deps)
  const [open, setOpen] = useState(false)
  const total = s.sections ? voiceTotal(s.sections) : null
  const bad = !!total?.need
  return (
    <section className={`vsBlock${bad ? ' vsBlock_bad' : ''}`} data-testid="voice-summary" data-need={total?.need ?? ''}>
      <div className="vsHead">
        <button type="button" className="vsBar" aria-expanded={open} onClick={() => setOpen(o => !o)} data-testid="voice-summary-toggle">
          <span className="vsArrow" aria-hidden="true">{open ? '▾' : '▸'}</span>
          <strong className="vsName">Что не озвучено</strong>
          <span className="vsState" data-testid="voice-summary-line">{s.sections ? `${summaryLine(s.sections)}${bad && !open ? ' — показать' : ''}` : 'проверяю…'}</span>
        </button>
        <HelpButton id="voice-summary" title="Что не озвучено" text={HELP_TEXT} />
      </div>
      {open && s.sections && (
        <ul className="vsList" data-testid="voice-summary-list">
          {s.sections.map(x => {
            const canVoice = x.need > 0 && (x.lines.length > 0 || x.words.length > 0)
            const canOpen = x.open && (x.open.block || onOpenSub)
            return (
              <li key={x.id} className={`vsRow${x.need ? ' vsRow_bad' : ''}`} data-testid={`vs-${x.id}`} data-need={x.need}>
                <div className="vsLine">
                  <span className="vsTitle">{x.group} → {x.title}</span>
                  <span className="vsCount" data-testid={`vs-${x.id}-count`}>{x.unknown ? 'не прочиталось' : x.total ? `озвучено ${x.done} из ${x.total}` : 'пока нечего озвучивать'}</span>
                </div>
                <p className="vsWhere">{x.where}{x.stale > 0 ? ` Текст изменён — переозвучить: ${x.stale}.` : ''}</p>
                <div className="vsActs">
                  {canVoice && <button type="button" className="vsMain" disabled={!!s.busy} onClick={() => s.voice(x)} data-testid={`vs-${x.id}-voice`}>{s.busy === x.id ? 'Озвучиваю…' : `Озвучить недостающие (${x.need})`}</button>}
                  {canOpen && <button type="button" className="vsLink" onClick={() => (x.open.block ? openBlock(x.open.block) : onOpenSub(x.open.sub))} data-testid={`vs-${x.id}-open`}>Открыть раздел</button>}
                  {!canOpen && x.path && <span className="vsPath">Где озвучить: {x.path}</span>}
                </div>
                {s.busy === x.id && s.step && <p className="vsStep" role="status">озвучиваю: {s.step}</p>}
                {s.errors[x.id] && <p className="vsErr" role="alert" data-testid={`vs-${x.id}-error`}>{s.errors[x.id]}</p>}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
